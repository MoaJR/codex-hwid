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
  createDraftArticle,
  listEditorialArticles,
} from "@/modules/content/editorial-store";
import { CreateArticleDraftSchema } from "@/modules/content/schemas";
import type { ArticleStatusName } from "@/modules/content/workflow.mjs";

export const dynamic = "force-dynamic";

const VALID_STATUS_FILTERS = new Set(["DRAFT", "IN_REVIEW", "PUBLISHED", "ARCHIVED"]);

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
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

    const { searchParams } = new URL(request.url);
    const rawStatus = searchParams.get("status")?.trim().toUpperCase() ?? "";
    const statusFilter = VALID_STATUS_FILTERS.has(rawStatus)
      ? (rawStatus as ArticleStatusName)
      : null;

    const items = await listEditorialArticles(statusFilter);
    return NextResponse.json({ items, total: items.length }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível carregar os conteúdos." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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
      { error: "FORBIDDEN", message: "Sem permissão para criar conteúdos." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 32 * 1024);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = CreateArticleDraftSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstMsg = parsed.error.issues[0]?.message ?? "Dados do rascunho inválidos.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstMsg },
      { status: 400 }
    );
  }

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
        { error: "RATE_LIMITED", message: "Limite de alterações editoriais atingido. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const result = await createDraftArticle(actor, parsed.data);
    if (!result.ok) {
      return NextResponse.json(
        {
          error: "SLUG_CONFLICT",
          message: "Já existe outro artigo cadastrado com este endereço (slug).",
        },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, article: result.article }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível criar o rascunho." },
      { status: 500 }
    );
  }
}
