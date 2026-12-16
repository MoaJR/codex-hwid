import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { cancelStaffAppointment } from "@/modules/scheduling/scheduling-store";
import { EmptyMutationSchema } from "@/modules/scheduling/schemas";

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

  const parsed = EmptyMutationSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Corpo JSON inválido." },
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

    const res = await cancelStaffAppointment(actor, id);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para cancelar consultas." },
          { status: 403 }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Consulta não encontrada." },
          { status: 404 }
        );
      }
      if (res.code === "APPOINTMENT_FINALIZED" || res.code === "INVALID_STATUS") {
        return NextResponse.json(
          {
            error: res.code,
            message: "Consultas concluídas ou registradas como ausência não podem ser canceladas.",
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
      {
        ok: true,
        appointment: res.appointment,
        alreadyCancelled: res.alreadyCancelled,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível cancelar a consulta." },
      { status: 500 }
    );
  }
}
