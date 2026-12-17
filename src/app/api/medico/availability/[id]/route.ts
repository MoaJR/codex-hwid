import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import {
  deleteAvailabilityEntry,
  updateAvailabilityException,
} from "@/modules/scheduling/scheduling-store";
import { UpdateAvailabilityExceptionSchema } from "@/modules/scheduling/schemas";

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

  const bodyCheck = await readBoundedJson(request, 4 * 1024);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = UpdateAvailabilityExceptionSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Dados de exceção inválidos.";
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
        { error: "RATE_LIMITED", message: "Limite de alterações atingido. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await updateAvailabilityException(actor, id, parsed.data);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para alterar a disponibilidade." },
          { status: 403 }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Exceção de disponibilidade não encontrada." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { error: "CLINIC_UNAVAILABLE", message: "Médico titular indisponível." },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, exception: res.exception }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível atualizar a exceção." },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
        { error: "RATE_LIMITED", message: "Limite de alterações atingido. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await deleteAvailabilityEntry(actor, id);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para alterar a disponibilidade." },
          { status: 403 }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Regra ou exceção não encontrada." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        { error: "CLINIC_UNAVAILABLE", message: "Médico titular indisponível." },
        { status: 503 }
      );
    }

    return NextResponse.json(
      { ok: true, removedType: res.removedType },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível remover o item de disponibilidade." },
      { status: 500 }
    );
  }
}
