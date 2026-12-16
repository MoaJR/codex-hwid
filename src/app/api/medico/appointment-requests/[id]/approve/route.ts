import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { approveAppointmentRequest } from "@/modules/scheduling/scheduling-store";
import { VersionedDecisionSchema } from "@/modules/scheduling/schemas";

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

  const parsed = VersionedDecisionSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Versão inválida para aprovação." },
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
        { error: "RATE_LIMITED", message: "Limite de decisões por minuto atingido." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await approveAppointmentRequest(actor, id, parsed.data);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para aprovar solicitações." },
          { status: 403 }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Solicitação não encontrada." },
          { status: 404 }
        );
      }
      if (res.code === "VERSION_CONFLICT" || res.code === "REQUEST_NOT_PENDING") {
        return NextResponse.json(
          {
            error: res.code,
            message: "Esta solicitação já foi decidida ou atualizada. Recarregue a fila.",
          },
          { status: 409 }
        );
      }
      if (res.code === "SLOT_CONFLICT") {
        return NextResponse.json(
          {
            error: "SLOT_CONFLICT",
            message:
              "O horário solicitado não está mais livre. A solicitação permanece na fila para recusa ou contato.",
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
      { error: "INTERNAL_ERROR", message: "Não foi possível aprovar a solicitação." },
      { status: 500 }
    );
  }
}
