import { NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  listSecretaryAccounts,
  provisionSecretaryAccount,
} from "@/modules/account/provisioning";

export const dynamic = "force-dynamic";

const ProvisionSecretarySchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome da secretária.").max(120),
    email: z.string().trim().email("Informe um e-mail válido.").max(180),
    initialPassword: z
      .string()
      .min(12, "A senha inicial deve ter pelo menos 12 caracteres.")
      .max(128),
  })
  .strict();

export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão administrativa obrigatória." },
      { status: 403 }
    );
  }

  try {
    const secretaries = await listSecretaryAccounts();
    return NextResponse.json({ ok: true, secretaries }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível carregar a equipe." },
      { status: 500 }
    );
  }
}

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

  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão administrativa obrigatória." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 1024);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = ProvisionSecretarySchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message ?? "Verifique os campos informados.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstIssue },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "admin:provision-secretary",
      actor.userId,
      10,
      15 * 60_000
    );

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message: "Limite de cadastros atingido. Aguarde alguns minutos.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const res = await provisionSecretaryAccount(actor, parsed.data);
    if (!res.ok) {
      if (res.code === "EMAIL_ALREADY_EXISTS") {
        return NextResponse.json(
          {
            error: "EMAIL_ALREADY_EXISTS",
            message: "Já existe uma conta cadastrada com este endereço de e-mail.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "FORBIDDEN", message: "Operação não autorizada." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { ok: true, secretary: res.secretary },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível criar o acesso da secretaria." },
      { status: 500 }
    );
  }
}
