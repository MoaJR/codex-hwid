import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { rescheduleStaffAppointment } from "@/modules/scheduling/scheduling-store";
import { RescheduleAppointmentSchema } from "@/modules/scheduling/schemas";

export async function PATCH(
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

  const bodyCheck = await readBoundedJson(request, 8 * 1024);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = RescheduleAppointmentSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Dados de reagendamento inválidos.";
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

    const res = await rescheduleStaffAppointment(actor, id, parsed.data);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para reagendar consultas." },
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
      if (res.code === "APPOINTMENT_FINALIZED") {
        return NextResponse.json(
          {
            error: "APPOINTMENT_FINALIZED",
            message: "Não é possível reagendar um atendimento já finalizado.",
          },
          { status: 409 }
        );
      }
      if (res.code === "INVALID_STATUS") {
        return NextResponse.json(
          {
            error: "INVALID_STATUS",
            message: "Somente consultas confirmadas podem ser reagendadas.",
          },
          { status: 409 }
        );
      }
      if (res.code === "SLOT_CONFLICT") {
        return NextResponse.json(
          {
            error: "SLOT_CONFLICT",
            message: "O novo horário não está disponível ou conflita com outro atendimento.",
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
      { error: "INTERNAL_ERROR", message: "Não foi possível reagendar a consulta." },
      { status: 500 }
    );
  }
}
