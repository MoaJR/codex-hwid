import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { consumeApiRateLimit } from "@/server/http/request-guards";
import { getStaffSchedulingWorkspace } from "@/modules/scheduling/scheduling-store";
import { AgendaWindowQuerySchema } from "@/modules/scheduling/schemas";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  const url = new URL(request.url);
  const rawFrom = url.searchParams.get("from") ?? undefined;
  const rawTo = url.searchParams.get("to") ?? undefined;
  const parsedWindow = AgendaWindowQuerySchema.safeParse({ from: rawFrom, to: rawTo });
  if (!parsedWindow.success) {
    const firstMsg = parsedWindow.error.issues[0]?.message ?? "Janela de datas inválida.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstMsg },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "scheduling:read",
      actor.userId,
      60,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas leituras em sequência. Aguarde um instante." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await getStaffSchedulingWorkspace(actor, {
      fromDateKey: parsedWindow.data.from,
      toDateKey: parsedWindow.data.to,
    });
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para operar a agenda." },
          { status: 403 }
        );
      }
      return NextResponse.json(
        { error: "CLINIC_UNAVAILABLE", message: "Perfil médico da clínica não disponível." },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, workspace: res.workspace }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível carregar a agenda." },
      { status: 500 }
    );
  }
}
