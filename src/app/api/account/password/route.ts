import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";

const ChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(12).max(128),
    confirmPassword: z.string().min(12).max(128),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.newPassword !== val.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "A confirmação não coincide com a nova senha.",
      });
    }
    if (val.newPassword === val.currentPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["newPassword"],
        message: "A nova senha deve ser diferente da senha atual.",
      });
    }
  });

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

  const parsed = ChangePasswordSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Verifique os campos informados.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstIssue },
      { status: 400 }
    );
  }

  const { currentPassword, newPassword } = parsed.data;

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "account:change-password",
      actor.userId,
      5,
      15 * 60_000
    );

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message:
            "Limite de tentativas de alteração de senha atingido. Aguarde alguns minutos antes de tentar novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const newPasswordHash = await hashPassword(newPassword);

    const outcome = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${actor.userId}))`;

      const credentialAccount = await tx.account.findFirst({
        where: {
          userId: actor.userId,
          providerId: "credential",
        },
        select: {
          id: true,
          password: true,
        },
      });

      if (!credentialAccount?.password) {
        return { ok: false as const, code: "INVALID_CURRENT_PASSWORD" as const };
      }

      const validCurrent = await verifyPassword({
        hash: credentialAccount.password,
        password: currentPassword,
      });

      if (!validCurrent) {
        await recordAuditEvent(tx, {
          action: "PASSWORD_CHANGE_REJECTED",
          outcome: "DENIED",
          source: "ACCOUNT_API",
          actorUserId: actor.userId,
          subjectUserId: actor.userId,
          resourceType: "Account",
          resourceId: credentialAccount.id,
        });
        return { ok: false as const, code: "INVALID_CURRENT_PASSWORD" as const };
      }

      await tx.account.update({
        where: { id: credentialAccount.id },
        data: { password: newPasswordHash },
      });

      const revoked = await tx.session.deleteMany({
        where: {
          userId: actor.userId,
          id: { not: actor.sessionId },
        },
      });

      await recordAuditEvent(tx, {
        action: "PASSWORD_CHANGED",
        outcome: "ALLOWED",
        source: "ACCOUNT_API",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "Account",
        resourceId: credentialAccount.id,
      });

      return { ok: true as const, revokedSessionsCount: revoked.count };
    });

    if (!outcome.ok) {
      return NextResponse.json(
        {
          error: "INVALID_CREDENTIALS",
          message: "A senha atual informada está incorreta.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        revokedSessionsCount: outcome.revokedSessionsCount,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível atualizar a senha no momento." },
      { status: 500 }
    );
  }
}
