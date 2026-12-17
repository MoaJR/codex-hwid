import "server-only";
import { SEED_ARTICLES, type StaticBlockKind } from "@/content/articles";
import { getPrisma, isDatabaseConfigured } from "@/server/db/client";
import {
  filterPublicArticles,
  isPubliclyPublished,
  type PublicArticleSummary,
} from "@/modules/content/publication.mjs";

export interface PublicArticleDetail extends PublicArticleSummary {
  blocks: Array<{
    position: number;
    kind: StaticBlockKind;
    text: string;
  }>;
}

async function loadArticlesSource() {
  if (isDatabaseConfigured()) {
    try {
      const prisma = getPrisma();
      const dbArticles = await prisma.article.findMany({
        where: {
          status: "PUBLISHED",
          publishedAt: { lte: new Date() },
        },
        select: {
          slug: true,
          title: true,
          summary: true,
          category: true,
          readingMinutes: true,
          status: true,
          publishedAt: true,
        },
        orderBy: { publishedAt: "desc" },
        take: 100,
      });

      if (dbArticles.length > 0) {
        return dbArticles;
      }

      const totalInDb = await prisma.article.count();
      if (totalInDb > 0) {
        return [];
      }
    } catch {
      // Fallback to versioned static articles when DB is offline during local/static rendering
    }
  }

  return SEED_ARTICLES;
}

export async function listPublicArticles(filters?: {
  query?: string | null;
  category?: string | null;
}): Promise<PublicArticleSummary[]> {
  const source = await loadArticlesSource();
  return filterPublicArticles(source, {
    query: filters?.query ?? null,
    category: filters?.category ?? null,
    now: new Date(),
  });
}

export async function listPublicCategories(): Promise<string[]> {
  const allPublished = await listPublicArticles();
  return Array.from(new Set(allPublished.map((a) => a.category))).sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  );
}

export async function getPublicArticleBySlug(slug: string): Promise<PublicArticleDetail | null> {
  const cleanSlug = slug.trim().toLowerCase();
  if (!cleanSlug) return null;

  if (isDatabaseConfigured()) {
    try {
      const prisma = getPrisma();
      const found = await prisma.article.findUnique({
        where: { slug: cleanSlug },
        select: {
          slug: true,
          title: true,
          summary: true,
          category: true,
          readingMinutes: true,
          status: true,
          publishedAt: true,
          blocks: {
            select: {
              position: true,
              kind: true,
              text: true,
            },
            orderBy: { position: "asc" },
          },
        },
      });

      if (found) {
        if (!isPubliclyPublished(found, new Date()) || !found.publishedAt) {
          return null;
        }
        return {
          slug: found.slug,
          title: found.title,
          summary: found.summary,
          category: found.category,
          readingMinutes: found.readingMinutes,
          publishedAt: found.publishedAt.toISOString(),
          blocks: found.blocks.map((b) => ({
            position: b.position,
            kind: b.kind,
            text: b.text,
          })),
        };
      }

      // If DB has seeded records and slug isn't found, check if DB is empty before static fallback
      const totalInDb = await prisma.article.count();
      if (totalInDb > 0) {
        return null;
      }
    } catch {
      // Fall back to static articles when DB is unavailable
    }
  }

  const staticMatch = SEED_ARTICLES.find((a) => a.slug === cleanSlug);
  if (!staticMatch || !isPubliclyPublished(staticMatch, new Date()) || !staticMatch.publishedAt) {
    return null;
  }

  return {
    slug: staticMatch.slug,
    title: staticMatch.title,
    summary: staticMatch.summary,
    category: staticMatch.category,
    readingMinutes: staticMatch.readingMinutes,
    publishedAt: new Date(staticMatch.publishedAt).toISOString(),
    blocks: staticMatch.blocks.map((b) => ({
      position: b.position,
      kind: b.kind,
      text: b.text,
    })),
  };
}
