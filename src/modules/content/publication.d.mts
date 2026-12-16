export interface PublicArticleSummary {
  slug: string;
  title: string;
  summary: string;
  category: string;
  readingMinutes: number;
  publishedAt: string;
}

export function normalizeSearchText(value: string): string;

export function isPubliclyPublished(
  article: { status?: string; publishedAt?: Date | string | null } | null | undefined,
  now?: Date
): boolean;

export function filterPublicArticles(
  articles: ReadonlyArray<unknown>,
  filters?: { query?: string | null; category?: string | null; now?: Date }
): PublicArticleSummary[];
