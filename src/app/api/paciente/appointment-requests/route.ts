import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { createPatientAppointmentRequest } from "@/modules/scheduling/scheduling-store";
import {
  CreatePatientAppointmentRequestSchema,
  IdempotencyKeyHeaderSchema,
} from "@/modules/scheduling/schemas";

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

  const rawIdem = request.headers.get("idempotency-key") ?? "";
  const idemParsed = IdempotencyKeyHeaderSchema.safeParse(rawIdem.trim());
  if (!idemParsed.success) {
    return NextResponse.json(
      {
        error: "IDEMPOTENCY_KEY_REQUIRED",
        message: "Cabeçalho Idempotency-Key (UUID) obrigatório.",
      },
      { status: 400 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 2048);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = CreatePatientAppointmentRequestSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Dados da solicitação inválidos.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstMsg },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "patient:booking-mutate",
      actor.userId,
      10,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas solicitações em sequência. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await createPatientAppointmentRequest(actor, parsed.data, idemParsed.data);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Apenas pacientes autenticados podem solicitar horários." },
          { status: 403 }
        );
      }
      if (res.code === "SERVICE_NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Serviço não encontrado no catálogo." },
          { status: 404 }
        );
      }
      if (res.code === "PATIENT_HAS_PENDING_REQUEST") {
        return NextResponse.json(
          {
            error: "PATIENT_HAS_PENDING_REQUEST",
            message:
              "Você já possui uma solicitação aguardando análise da equipe. Retire a solicitação atual caso deseje escolher outro horário.",
          },
          { status: 409 }
        );
      }
      if (res.code === "SLOT_CONFLICT") {
        return NextResponse.json(
          {
            error: "SLOT_CONFLICT",
            message: "Este horário não está mais disponível para solicitação. Escolha outra opção.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "CLINIC_UNAVAILABLE", message: "Agenda indisponível no momento." },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { ok: true, request: res.request, replayed: res.replayed },
      { status: res.replayed ? 200 : 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível enviar a solicitação." },
      { status: 500 }
    );
  }
}
