import { NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";
import { provisionPatientAccount } from "@/modules/account/provisioning";
import { searchPatientsForPalette } from "@/modules/patients/patient-directory-store";

export const dynamic = "force-dynamic";

const ProvisionPatientSchema = z
  .object({
    name: z.string().trim().min(2, "Informe o nome do paciente.").max(120),
    email: z.string().trim().email("Informe um e-mail válido para o paciente.").max(180),
    initialPassword: z
      .string()
      .min(12, "A senha inicial deve ter pelo menos 12 caracteres.")
      .max(128),
  })
  .strict();

/**
 * Busca curta de pacientes para a paleta ⌘K do painel (nome ou e-mail).
 * Equipe operacional (DOCTOR/SECRETARY) apenas; projeta id, nome e e-mail; `no-store`.
 */
export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  const isDoctor = actor.roles.includes(ROLES.DOCTOR);
  const allowed = isDoctor
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  if (!allowed) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão de agenda clínica obrigatória." },
      { status: 403 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "scheduling:patient-search",
      actor.userId,
      120,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas buscas em sequência. Aguarde um instante." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds), "Cache-Control": "no-store" },
        }
      );
    }

    const rawQuery = (new URL(request.url).searchParams.get("q") ?? "").trim();
    if (rawQuery.length === 1) {
      return NextResponse.json(
        { ok: true, items: [] },
        { status: 200, headers: { "Cache-Control": "no-store" } }
      );
    }

    const res = await searchPatientsForPalette(actor, rawQuery);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para consultar pacientes." },
          { status: 403, headers: { "Cache-Control": "no-store" } }
        );
      }
      return NextResponse.json(
        { error: "UNAVAILABLE", message: "Não foi possível buscar pacientes agora." },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: true, items: res.items },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível buscar pacientes agora." },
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

  const isDoctor = actor.roles.includes(ROLES.DOCTOR);
  const allowed = isDoctor
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  if (!allowed) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão de agenda clínica obrigatória." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 1024);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = ProvisionPatientSchema.safeParse(bodyCheck.data);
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
      "scheduling:provision-patient",
      actor.userId,
      20,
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

    const res = await provisionPatientAccount(actor, parsed.data);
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

    return NextResponse.json({ ok: true, patient: res.patient }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível cadastrar o acesso do paciente." },
      { status: 500 }
    );
  }
}
