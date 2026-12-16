import "server-only";
import { Prisma } from "@prisma/client";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import {
  evaluateEditorialTransition,
  type ArticleStatusName,
  type EditorialActionName,
} from "@/modules/content/workflow.mjs";
import type { StaticBlockKind } from "@/content/articles";

export interface EditorialBlockDto {
  position: number;
  kind: StaticBlockKind;
  text: string;
}

export interface EditorialArticleListItem {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  readingMinutes: number;
  status: ArticleStatusName;
  version: number;
  publishedAt: string | null;
  updatedAt: string;
  blocksCount: number;
}

export interface EditorialArticleDetail extends EditorialArticleListItem {
  blocks: EditorialBlockDto[];
}

export interface AdminEditorialSummary {
  counts: {
    total: number;
    draft: number;
    inReview: number;
    published: number;
    archived: number;
  };
  recentArticles: EditorialArticleListItem[];
}

export interface DraftMutationInput {
  title: string;
  slug: string;
  summary: string;
  category: string;
  readingMinutes: number;
  blocks: Array<{
    kind: StaticBlockKind;
    text: string;
  }>;
}

function mapListItem(row: {
  id: string;
  slug: string;
  title: string;
  summary: string;
  category: string;
  readingMinutes: number;
  status: ArticleStatusName;
  version: number;
  publishedAt: Date | null;
  updatedAt: Date;
  _count: { blocks: number };
}): EditorialArticleListItem {
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    summary: row.summary,
    category: row.category,
    readingMinutes: row.readingMinutes,
    status: row.status,
    version: row.version,
    publishedAt: row.publishedAt ? row.publishedAt.toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
    blocksCount: row._count.blocks,
  };
}

export async function listEditorialArticles(
  statusFilter?: ArticleStatusName | null
): Promise<EditorialArticleListItem[]> {
  const prisma = getPrisma();
  const rows = await prisma.article.findMany({
    where: statusFilter ? { status: statusFilter } : undefined,
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      category: true,
      readingMinutes: true,
      status: true,
      version: true,
      publishedAt: true,
      updatedAt: true,
      _count: { select: { blocks: true } },
    },
    orderBy: [{ updatedAt: "desc" }, { title: "asc" }],
    take: 100,
  });

  return rows.map(mapListItem);
}

export async function getEditorialArticleById(
  id: string
): Promise<EditorialArticleDetail | null> {
  const prisma = getPrisma();
  const row = await prisma.article.findUnique({
    where: { id },
    select: {
      id: true,
      slug: true,
      title: true,
      summary: true,
      category: true,
      readingMinutes: true,
      status: true,
      version: true,
      publishedAt: true,
      updatedAt: true,
      blocks: {
        select: {
          position: true,
          kind: true,
          text: true,
        },
        orderBy: { position: "asc" },
      },
      _count: { select: { blocks: true } },
    },
  });

  if (!row) return null;

  return {
    ...mapListItem(row),
    blocks: row.blocks.map((b) => ({
      position: b.position,
      kind: b.kind,
      text: b.text,
    })),
  };
}

/**
 * Administrative editorial overview — strictly touches Article metadata only.
 * Never queries clinical, scheduling, or patient tables (per docs/SECURITY.md).
 */
export async function getAdminEditorialSummary(): Promise<AdminEditorialSummary> {
  const prisma = getPrisma();
  const [grouped, recentRows] = await Promise.all([
    prisma.article.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.article.findMany({
      select: {
        id: true,
        slug: true,
        title: true,
        summary: true,
        category: true,
        readingMinutes: true,
        status: true,
        version: true,
        publishedAt: true,
        updatedAt: true,
        _count: { select: { blocks: true } },
      },
      orderBy: { updatedAt: "desc" },
      take: 6,
    }),
  ]);

  const counts = {
    total: 0,
    draft: 0,
    inReview: 0,
    published: 0,
    archived: 0,
  };

  for (const item of grouped) {
    const n = item._count._all;
    counts.total += n;
    if (item.status === "DRAFT") counts.draft = n;
    else if (item.status === "IN_REVIEW") counts.inReview = n;
    else if (item.status === "PUBLISHED") counts.published = n;
    else if (item.status === "ARCHIVED") counts.archived = n;
  }

  return {
    counts,
    recentArticles: recentRows.map(mapListItem),
  };
}

export async function createDraftArticle(
  actor: VerifiedActor,
  input: DraftMutationInput
): Promise<
  | { ok: true; article: EditorialArticleDetail }
  | { ok: false; code: "SLUG_CONFLICT" }
> {
  const prisma = getPrisma();

  try {
    const createdId = await prisma.$transaction(async (tx) => {
      const existingSlug = await tx.article.findUnique({
        where: { slug: input.slug },
        select: { id: true },
      });
      if (existingSlug) {
        throw new Error("SLUG_CONFLICT");
      }

      const created = await tx.article.create({
        data: {
          slug: input.slug,
          title: input.title,
          summary: input.summary,
          category: input.category,
          readingMinutes: input.readingMinutes,
          status: "DRAFT",
          version: 1,
          authorUserId: actor.userId,
          blocks: {
            create: input.blocks.map((block, index) => ({
              position: index,
              kind: block.kind,
              text: block.text,
            })),
          },
        },
        select: { id: true },
      });

      await recordAuditEvent(tx, {
        action: "ARTICLE_DRAFT_CREATED",
        outcome: "ALLOWED",
        source: "EDITORIAL_CMS",
        actorUserId: actor.userId,
        resourceType: "Article",
        resourceId: created.id,
      });

      return created.id;
    });

    const detail = await getEditorialArticleById(createdId);
    if (!detail) {
      throw new Error("CREATED_ARTICLE_NOT_FOUND");
    }
    return { ok: true, article: detail };
  } catch (err) {
    if (
      (err instanceof Error && err.message === "SLUG_CONFLICT") ||
      (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002")
    ) {
      return { ok: false, code: "SLUG_CONFLICT" };
    }
    throw err;
  }
}

export async function updateDraftArticle(
  actor: VerifiedActor,
  articleId: string,
  input: DraftMutationInput & { version: number }
): Promise<
  | { ok: true; article: EditorialArticleDetail }
  | {
      ok: false;
      code: "NOT_FOUND" | "EDIT_REQUIRES_DRAFT" | "VERSION_CONFLICT" | "SLUG_CONFLICT";
    }
> {
  const prisma = getPrisma();

  try {
    const txOutcome = await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${articleId}))`;

      const existing = await tx.article.findUnique({
        where: { id: articleId },
        select: {
          id: true,
          slug: true,
          status: true,
          version: true,
        },
      });

      if (!existing) {
        return { ok: false as const, code: "NOT_FOUND" as const };
      }

      if (existing.status !== "DRAFT") {
        return { ok: false as const, code: "EDIT_REQUIRES_DRAFT" as const };
      }

      if (existing.version !== input.version) {
        return { ok: false as const, code: "VERSION_CONFLICT" as const };
      }

      if (input.slug !== existing.slug) {
        const slugOwner = await tx.article.findUnique({
          where: { slug: input.slug },
          select: { id: true },
        });
        if (slugOwner && slugOwner.id !== articleId) {
          return { ok: false as const, code: "SLUG_CONFLICT" as const };
        }
      }

      await tx.articleBlock.deleteMany({
        where: { articleId },
      });

      await tx.article.update({
        where: { id: articleId },
        data: {
          slug: input.slug,
          title: input.title,
          summary: input.summary,
          category: input.category,
          readingMinutes: input.readingMinutes,
          version: { increment: 1 },
          blocks: {
            create: input.blocks.map((block, index) => ({
              position: index,
              kind: block.kind,
              text: block.text,
            })),
          },
        },
      });

      await recordAuditEvent(tx, {
        action: "ARTICLE_DRAFT_UPDATED",
        outcome: "ALLOWED",
        source: "EDITORIAL_CMS",
        actorUserId: actor.userId,
        resourceType: "Article",
        resourceId: articleId,
      });

      return { ok: true as const };
    });

    if (!txOutcome.ok) {
      return txOutcome;
    }

    const detail = await getEditorialArticleById(articleId);
    if (!detail) {
      return { ok: false, code: "NOT_FOUND" };
    }
    return { ok: true, article: detail };
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, code: "SLUG_CONFLICT" };
    }
    throw err;
  }
}

export async function transitionArticleStatus(
  actor: VerifiedActor,
  articleId: string,
  input: { action: EditorialActionName; version: number }
): Promise<
  | { ok: true; article: EditorialArticleDetail }
  | {
      ok: false;
      code: "NOT_FOUND" | "FORBIDDEN" | "INVALID_TRANSITION" | "VERSION_CONFLICT";
    }
> {
  const prisma = getPrisma();

  const txOutcome = await prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${articleId}))`;

    const existing = await tx.article.findUnique({
      where: { id: articleId },
      select: {
        id: true,
        status: true,
        version: true,
        publishedAt: true,
      },
    });

    if (!existing) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }

    if (existing.version !== input.version) {
      return { ok: false as const, code: "VERSION_CONFLICT" as const };
    }

    const decision = evaluateEditorialTransition(actor, existing.status, input.action);
    if (!decision.ok || !decision.nextStatus || !decision.auditAction) {
      return {
        ok: false as const,
        code: decision.code === "FORBIDDEN" ? ("FORBIDDEN" as const) : ("INVALID_TRANSITION" as const),
      };
    }

    const updateData: Prisma.ArticleUpdateInput = {
      status: decision.nextStatus,
      version: { increment: 1 },
    };

    if (decision.updatesPublishedAt === "SET_NOW") {
      updateData.publishedAt = new Date();
      updateData.reviewer = { connect: { id: actor.userId } };
    }

    await tx.article.update({
      where: { id: articleId },
      data: updateData,
    });

    await recordAuditEvent(tx, {
      action: decision.auditAction,
      outcome: "ALLOWED",
      source: "EDITORIAL_CMS",
      actorUserId: actor.userId,
      resourceType: "Article",
      resourceId: articleId,
    });

    return { ok: true as const };
  });

  if (!txOutcome.ok) {
    return txOutcome;
  }

  const detail = await getEditorialArticleById(articleId);
  if (!detail) {
    return { ok: false, code: "NOT_FOUND" };
  }
  return { ok: true, article: detail };
}
