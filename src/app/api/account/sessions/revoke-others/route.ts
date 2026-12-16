import { NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";

const EmptyObjectSchema = z.object({}).strict();

export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) {
    return originCheck.response;
  }

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  if (!canAccess(actor, PERMISSIONS.ACCOUNT_SELF, { targetUserId: actor.userId })) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Operação não autorizada." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 1024);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = EmptyObjectSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Contrato de requisição inválido." },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "account:revoke-others",
      actor.userId,
      5,
      60_000
    );

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message: "Muitas tentativas em sequência. Aguarde um instante antes de tentar novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const revokedCount = await prisma.$transaction(async (tx) => {
      const deleted = await tx.session.deleteMany({
        where: {
          userId: actor.userId,
          id: { not: actor.sessionId },
        },
      });

      await recordAuditEvent(tx, {
        action: "OTHER_SESSIONS_REVOKED",
        outcome: "ALLOWED",
        source: "ACCOUNT_API",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "Session",
      });

      return deleted.count;
    });

    return NextResponse.json(
      {
        ok: true,
        revokedCount,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível encerrar os outros acessos." },
      { status: 500 }
    );
  }
}
