import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { createStaffAppointment } from "@/modules/scheduling/scheduling-store";
import {
  CreateStaffAppointmentSchema,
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

  const bodyCheck = await readBoundedJson(request, 8 * 1024);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = CreateStaffAppointmentSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Dados da consulta inválidos.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstMsg },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "scheduling:mutate",
      actor.userId,
      10,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Limite de agendamentos por minuto atingido." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await createStaffAppointment(actor, parsed.data, idemParsed.data);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para criar consultas." },
          { status: 403 }
        );
      }
      if (res.code === "PATIENT_NOT_FOUND" || res.code === "SERVICE_NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Paciente ou serviço não encontrado." },
          { status: 404 }
        );
      }
      if (res.code === "SLOT_CONFLICT") {
        return NextResponse.json(
          {
            error: "SLOT_CONFLICT",
            message: "Este horário não está disponível ou conflita com outro atendimento.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "CLINIC_UNAVAILABLE", message: "Médico titular indisponível." },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { ok: true, appointment: res.appointment, replayed: res.replayed },
      { status: res.replayed ? 200 : 201 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível agendar a consulta." },
      { status: 500 }
    );
  }
}
