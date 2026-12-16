import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { recordStaffAppointmentOutcome } from "@/modules/scheduling/scheduling-store";
import { AppointmentOutcomeSchema } from "@/modules/scheduling/schemas";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 1024);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = AppointmentOutcomeSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg =
      parsed.error.issues[0]?.message ?? "Dados inválidos para desfecho da consulta.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstMsg },
      { status: 400 }
    );
  }

  const { id } = await context.params;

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
        { error: "RATE_LIMITED", message: "Limite de alterações por minuto atingido." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await recordStaffAppointmentOutcome(actor, id, parsed.data);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para registrar desfecho da consulta." },
          { status: 403 }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Consulta não encontrada." },
          { status: 404 }
        );
      }
      if (res.code === "VERSION_CONFLICT") {
        return NextResponse.json(
          {
            error: "VERSION_CONFLICT",
            message: "Esta consulta foi alterada em outra sessão. Atualize a agenda.",
          },
          { status: 409 }
        );
      }
      if (res.code === "APPOINTMENT_NOT_STARTED") {
        return NextResponse.json(
          {
            error: "APPOINTMENT_NOT_STARTED",
            message:
              "Só é possível registrar conclusão ou ausência após o horário de início da consulta.",
          },
          { status: 409 }
        );
      }
      if (res.code === "ALREADY_FINALIZED") {
        return NextResponse.json(
          {
            error: "ALREADY_FINALIZED",
            message: "O desfecho desta consulta já foi registrado anteriormente.",
          },
          { status: 409 }
        );
      }
      if (res.code === "INVALID_STATUS" || res.code === "INVALID_OUTCOME") {
        return NextResponse.json(
          {
            error: res.code,
            message: "Consultas canceladas ou fora do fluxo confirmado não podem receber desfecho.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { error: "CLINIC_UNAVAILABLE", message: "Médico titular indisponível." },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, appointment: res.appointment }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível registrar o desfecho da consulta." },
      { status: 500 }
    );
  }
}
