import { NextResponse } from "next/server";
import { z } from "zod";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { bootstrapInitialOwnerAccount } from "@/modules/account/provisioning";

export const dynamic = "force-dynamic";

const InitialOwnerSetupSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome do médico titular.").max(120),
    email: z.string().trim().email("Informe um e-mail institucional válido.").max(180),
    password: z
      .string()
      .min(12, "Por segurança, a senha deve ter no mínimo 12 caracteres.")
      .max(128),
    confirmPassword: z
      .string()
      .min(12, "Confirme a senha com no mínimo 12 caracteres.")
      .max(128),
    setupCode: z
      .string()
      .trim()
      .min(16, "Informe a chave de autorização do ambiente.")
      .max(256),
  })
  .strict()
  .superRefine((val, ctx) => {
    if (val.password !== val.confirmPassword) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["confirmPassword"],
        message: "A confirmação não coincide com a senha informada.",
      });
    }
  });

export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) {
    return originCheck.response;
  }

  const bodyCheck = await readBoundedJson(request, 2048);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = InitialOwnerSetupSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Verifique os campos informados.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstIssue },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const existingUsers = await prisma.user.count({ take: 1 });
    if (existingUsers > 0) {
      return NextResponse.json(
        {
          error: "SETUP_ALREADY_COMPLETED",
          message:
            "A conta titular do consultório já foi ativada. Esta rota está bloqueada permanentemente.",
        },
        { status: 409 }
      );
    }

    const rate = await consumeApiRateLimit(
      prisma,
      "setup:initial-owner",
      "global",
      5,
      15 * 60_000
    );

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message:
            "Limite de tentativas de ativação atingido. Aguarde 15 minutos antes de tentar novamente.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const res = await bootstrapInitialOwnerAccount({
      name: parsed.data.name,
      email: parsed.data.email,
      password: parsed.data.password,
      setupCode: parsed.data.setupCode,
    });

    if (!res.ok) {
      if (res.code === "SETUP_ALREADY_COMPLETED") {
        return NextResponse.json(
          {
            error: "SETUP_ALREADY_COMPLETED",
            message:
              "A conta titular do consultório já foi ativada. Esta rota está bloqueada permanentemente.",
          },
          { status: 409 }
        );
      }

      if (res.code === "INVALID_SETUP_CODE") {
        return NextResponse.json(
          {
            error: "INVALID_SETUP_CODE",
            message:
              "Chave de autorização do ambiente inválida. Confira o valor configurado na Vercel.",
          },
          { status: 403 }
        );
      }

      return NextResponse.json(
        {
          error: "AUTH_NOT_READY",
          message: "O ambiente de autenticação ainda não está habilitado.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        servicesSeeded: res.servicesSeeded,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "Não foi possível concluir a ativação inicial no momento.",
      },
      { status: 500 }
    );
  }
}
