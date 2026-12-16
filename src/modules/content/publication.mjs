/**
 * Pure publication visibility & accent-insensitive search rules for the public blog.
 * Never exposes drafts, archived items, invalid dates, or future-dated articles.
 */

/**
 * Normalizes text for accent-insensitive, case-insensitive search.
 * @param {string} value
 * @returns {string}
 */
export function normalizeSearchText(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/**
 * Checks if an article is publicly visible at `now`.
 * @param {{
 *   status?: string,
 *   publishedAt?: Date | string | null
 * } | null | undefined} article
 * @param {Date} [now]
 * @returns {boolean}
 */
export function isPubliclyPublished(article, now = new Date()) {
  if (!article || article.status !== "PUBLISHED" || !article.publishedAt) {
    return false;
  }
  const pubDate =
    article.publishedAt instanceof Date
      ? article.publishedAt
      : new Date(article.publishedAt);

  if (Number.isNaN(pubDate.getTime())) {
    return false;
  }
  return pubDate.getTime() <= now.getTime();
}

/**
 * Filters and sorts articles for public listing, stripping internal fields via allowlist.
 * @param {Array<any>} articles
 * @param {{ query?: string | null, category?: string | null, now?: Date }} [filters]
 */
export function filterPublicArticles(articles, filters = {}) {
  if (!Array.isArray(articles)) return [];
  const now = filters.now instanceof Date ? filters.now : new Date();
  const normalizedQuery = normalizeSearchText(filters.query ?? "");
  const normalizedCategory = normalizeSearchText(filters.category ?? "");

  return articles
    .filter((article) => isPubliclyPublished(article, now))
    .filter((article) => {
      if (!normalizedCategory) return true;
      return normalizeSearchText(article.category) === normalizedCategory;
    })
    .filter((article) => {
      if (!normalizedQuery) return true;
      const haystack = normalizeSearchText(
        `${article.title ?? ""} ${article.summary ?? ""} ${article.category ?? ""}`
      );
      return haystack.includes(normalizedQuery);
    })
    .sort((a, b) => {
      const timeA = new Date(a.publishedAt).getTime();
      const timeB = new Date(b.publishedAt).getTime();
      return timeB - timeA;
    })
    .map((article) => ({
      slug: String(article.slug),
      title: String(article.title),
      summary: String(article.summary),
      category: String(article.category),
      readingMinutes: Number(article.readingMinutes),
      publishedAt: new Date(article.publishedAt).toISOString(),
    }));
}
