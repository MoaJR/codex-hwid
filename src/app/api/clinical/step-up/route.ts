import { NextResponse } from "next/server";
import { z } from "zod";
import { verifyPassword } from "better-auth/crypto";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { CLINICAL_STEP_UP_WINDOW_MS } from "@/modules/clinical/step-up.mjs";

export const dynamic = "force-dynamic";

const StepUpSchema = z.object({ password: z.string().min(1).max(128) }).strict();

/**
 * Gate G4-A — reautenticação recente para escopo clínico.
 * Confirma a senha atual do médico (Better Auth) e marca apenas a sessão atual
 * com `clinicalStepUpAt`. Nunca aceita usuário, sessão ou marcação vindos do cliente.
 */
export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  if (!canAccess(actor, PERMISSIONS.CLINICAL_READ)) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 512);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = StepUpSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Informe sua senha atual." },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "clinical:step-up",
      actor.userId,
      5,
      15 * 60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas tentativas. Aguarde antes de tentar novamente." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const credentialAccount = await prisma.account.findFirst({
      where: { userId: actor.userId, providerId: "credential" },
      select: { id: true, password: true },
    });

    const valid =
      credentialAccount?.password &&
      (await verifyPassword({
        hash: credentialAccount.password,
        password: parsed.data.password,
      }));

    if (!valid) {
      await recordAuditEvent(prisma, {
        action: "CLINICAL_STEP_UP_REJECTED",
        outcome: "DENIED",
        source: "CLINICAL_STEP_UP_API",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "Session",
        resourceId: actor.sessionId,
      });
      return NextResponse.json(
        { error: "INVALID_CREDENTIALS", message: "Senha atual incorreta." },
        { status: 400 }
      );
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.session.updateMany({
        where: { id: actor.sessionId, userId: actor.userId },
        data: { clinicalStepUpAt: now },
      });
      await recordAuditEvent(tx, {
        action: "CLINICAL_STEP_UP_GRANTED",
        outcome: "ALLOWED",
        source: "CLINICAL_STEP_UP_API",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "Session",
        resourceId: actor.sessionId,
      });
    });

    return NextResponse.json(
      {
        ok: true,
        expiresAt: new Date(now.getTime() + CLINICAL_STEP_UP_WINDOW_MS).toISOString(),
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível confirmar a sessão agora." },
      { status: 500 }
    );
  }
}
