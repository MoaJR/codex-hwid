export type ArticleStatusName = "DRAFT" | "IN_REVIEW" | "PUBLISHED" | "ARCHIVED";
export type EditorialActionName =
  | "SUBMIT_REVIEW"
  | "PUBLISH"
  | "RETURN_TO_DRAFT"
  | "ARCHIVE";

export const ARTICLE_STATUSES: Readonly<{
  DRAFT: "DRAFT";
  IN_REVIEW: "IN_REVIEW";
  PUBLISHED: "PUBLISHED";
  ARCHIVED: "ARCHIVED";
}>;

export const EDITORIAL_ACTIONS: Readonly<{
  SUBMIT_REVIEW: "SUBMIT_REVIEW";
  PUBLISH: "PUBLISH";
  RETURN_TO_DRAFT: "RETURN_TO_DRAFT";
  ARCHIVE: "ARCHIVE";
}>;

export const ARTICLE_STATUS_LABELS: Readonly<Record<ArticleStatusName, string>>;

export function slugifyTitle(value: string): string;
export function isValidArticleSlug(slug: string): boolean;

export function evaluateEditorialTransition(
  actor: { userId?: string | null; roles?: unknown } | null | undefined,
  currentStatus: string,
  action: string
): {
  ok: boolean;
  code: "ALLOWED" | "FORBIDDEN" | "INVALID_TRANSITION";
  nextStatus?: ArticleStatusName;
  auditAction?: string;
  updatesPublishedAt?: "SET_NOW" | "KEEP";
};

export function availableEditorialActions(
  actor: { userId?: string | null; roles?: unknown } | null | undefined,
  currentStatus: string
): EditorialActionName[];
