import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { transitionArticleStatus } from "@/modules/content/editorial-store";
import { TransitionArticleSchema } from "@/modules/content/schemas";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  if (!canAccess(actor, PERMISSIONS.CONTENT_WRITE)) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Sem permissão editorial." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 2048);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = TransitionArticleSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Transição editorial inválida.";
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
      "editorial:mutate",
      actor.userId,
      15,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas transições em sequência. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const result = await transitionArticleStatus(actor, id, parsed.data);
    if (!result.ok) {
      if (result.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Artigo não encontrado." },
          { status: 404 }
        );
      }
      if (result.code === "FORBIDDEN") {
        return NextResponse.json(
          {
            error: "FORBIDDEN",
            message: "Somente o médico responsável pode publicar ou retirar artigos publicados.",
          },
          { status: 403 }
        );
      }
      if (result.code === "VERSION_CONFLICT") {
        return NextResponse.json(
          {
            error: "VERSION_CONFLICT",
            message: "A versão do artigo mudou em outra sessão. Recarregue antes de continuar.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error: "INVALID_TRANSITION",
          message: "Esta transição de estado não é permitida para a situação atual do artigo.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, article: result.article }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível alterar o estado do artigo." },
      { status: 500 }
    );
  }
}
