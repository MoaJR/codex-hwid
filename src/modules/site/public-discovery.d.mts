export const PUBLIC_STATIC_PATHS: ReadonlyArray<string>;

export const ROBOTS_DISALLOW_PATHS: ReadonlyArray<string>;

export type SitemapChangeFrequency =
  | "always"
  | "hourly"
  | "daily"
  | "weekly"
  | "monthly"
  | "yearly"
  | "never";

export interface PublicSitemapEntry {
  url: string;
  lastModified?: string;
  changeFrequency: SitemapChangeFrequency;
  priority: number;
}

export function normalizeSiteOrigin(rawOrigin: unknown): string | null;

export function resolvePublicSiteOrigin(
  env?: Record<string, string | undefined>
): string | null;

export function buildPublicSitemapEntries(options?: {
  origin?: unknown;
  articles?: ReadonlyArray<{ slug?: unknown; publishedAt?: unknown }>;
  now?: Date;
}): PublicSitemapEntry[];
