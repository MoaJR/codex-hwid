import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  getEditorialArticleById,
  updateDraftArticle,
} from "@/modules/content/editorial-store";
import { UpdateArticleDraftSchema } from "@/modules/content/schemas";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "editorial:list",
      actor.userId,
      60,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas consultas em sequência. Aguarde um instante." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const article = await getEditorialArticleById(id);
    if (!article) {
      return NextResponse.json(
        { error: "NOT_FOUND", message: "Artigo não encontrado." },
        { status: 404 }
      );
    }

    return NextResponse.json({ article }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível carregar o artigo." },
      { status: 500 }
    );
  }
}

export async function PATCH(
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
      { error: "FORBIDDEN", message: "Sem permissão para editar conteúdos." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 32 * 1024);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = UpdateArticleDraftSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Dados de atualização inválidos.";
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
      20,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Limite de edições atingido. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const result = await updateDraftArticle(actor, id, parsed.data);
    if (!result.ok) {
      if (result.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Artigo não encontrado." },
          { status: 404 }
        );
      }
      if (result.code === "EDIT_REQUIRES_DRAFT") {
        return NextResponse.json(
          {
            error: "EDIT_REQUIRES_DRAFT",
            message: "Retorne o artigo ao estado de rascunho antes de editar o texto.",
          },
          { status: 409 }
        );
      }
      if (result.code === "VERSION_CONFLICT") {
        return NextResponse.json(
          {
            error: "VERSION_CONFLICT",
            message: "Este artigo foi atualizado em outra sessão. Recarregue a página para continuar.",
          },
          { status: 409 }
        );
      }
      return NextResponse.json(
        {
          error: "SLUG_CONFLICT",
          message: "Já existe outro artigo utilizando este endereço (slug).",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, article: result.article }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível salvar as alterações." },
      { status: 500 }
    );
  }
}
