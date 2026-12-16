import { canAccess, PERMISSIONS } from "../access/policy.mjs";

export const ARTICLE_STATUSES = Object.freeze({
  DRAFT: "DRAFT",
  IN_REVIEW: "IN_REVIEW",
  PUBLISHED: "PUBLISHED",
  ARCHIVED: "ARCHIVED",
});

export const EDITORIAL_ACTIONS = Object.freeze({
  SUBMIT_REVIEW: "SUBMIT_REVIEW",
  PUBLISH: "PUBLISH",
  RETURN_TO_DRAFT: "RETURN_TO_DRAFT",
  ARCHIVE: "ARCHIVE",
});

export const ARTICLE_STATUS_LABELS = Object.freeze({
  DRAFT: "Rascunho",
  IN_REVIEW: "Em revisão",
  PUBLISHED: "Publicado",
  ARCHIVED: "Arquivado",
});

const SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Generates a URL-safe kebab-case slug from a Portuguese title.
 * @param {string} value
 * @returns {string}
 */
export function slugifyTitle(value) {
  if (typeof value !== "string") return "";
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
    .replace(/-+$/g, "");
}

/**
 * Checks whether a slug satisfies canonical database constraints.
 * @param {string} slug
 * @returns {boolean}
 */
export function isValidArticleSlug(slug) {
  return (
    typeof slug === "string" &&
    slug.length >= 3 &&
    slug.length <= 120 &&
    SLUG_REGEX.test(slug)
  );
}

/**
 * Pure workflow and RBAC state machine for editorial transitions.
 * - ADMIN or DOCTOR (`content.write`) can write drafts, submit to review, and archive/restore non-public items.
 * - Only DOCTOR (`content.publish`) can publish to the public blog OR withdraw/archive an already PUBLISHED article.
 *
 * @param {{ userId?: string | null, roles?: unknown } | null | undefined} actor
 * @param {string} currentStatus
 * @param {string} action
 * @returns {{
 *   ok: boolean,
 *   code: "ALLOWED" | "FORBIDDEN" | "INVALID_TRANSITION",
 *   nextStatus?: string,
 *   auditAction?: string,
 *   updatesPublishedAt?: "SET_NOW" | "KEEP"
 * }}
 */
export function evaluateEditorialTransition(actor, currentStatus, action) {
  if (!canAccess(actor, PERMISSIONS.CONTENT_WRITE)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const canPublish = canAccess(actor, PERMISSIONS.CONTENT_PUBLISH);

  switch (action) {
    case EDITORIAL_ACTIONS.SUBMIT_REVIEW: {
      if (currentStatus !== ARTICLE_STATUSES.DRAFT) {
        return { ok: false, code: "INVALID_TRANSITION" };
      }
      return {
        ok: true,
        code: "ALLOWED",
        nextStatus: ARTICLE_STATUSES.IN_REVIEW,
        auditAction: "ARTICLE_SUBMITTED_FOR_REVIEW",
        updatesPublishedAt: "KEEP",
      };
    }

    case EDITORIAL_ACTIONS.PUBLISH: {
      if (!canPublish) {
        return { ok: false, code: "FORBIDDEN" };
      }
      if (
        currentStatus !== ARTICLE_STATUSES.DRAFT &&
        currentStatus !== ARTICLE_STATUSES.IN_REVIEW
      ) {
        return { ok: false, code: "INVALID_TRANSITION" };
      }
      return {
        ok: true,
        code: "ALLOWED",
        nextStatus: ARTICLE_STATUSES.PUBLISHED,
        auditAction: "ARTICLE_PUBLISHED",
        updatesPublishedAt: "SET_NOW",
      };
    }

    case EDITORIAL_ACTIONS.RETURN_TO_DRAFT: {
      if (
        currentStatus !== ARTICLE_STATUSES.IN_REVIEW &&
        currentStatus !== ARTICLE_STATUSES.PUBLISHED &&
        currentStatus !== ARTICLE_STATUSES.ARCHIVED
      ) {
        return { ok: false, code: "INVALID_TRANSITION" };
      }
      if (currentStatus === ARTICLE_STATUSES.PUBLISHED && !canPublish) {
        return { ok: false, code: "FORBIDDEN" };
      }
      return {
        ok: true,
        code: "ALLOWED",
        nextStatus: ARTICLE_STATUSES.DRAFT,
        auditAction: "ARTICLE_RETURNED_TO_DRAFT",
        updatesPublishedAt: "KEEP",
      };
    }

    case EDITORIAL_ACTIONS.ARCHIVE: {
      if (currentStatus === ARTICLE_STATUSES.ARCHIVED) {
        return { ok: false, code: "INVALID_TRANSITION" };
      }
      if (
        currentStatus !== ARTICLE_STATUSES.DRAFT &&
        currentStatus !== ARTICLE_STATUSES.IN_REVIEW &&
        currentStatus !== ARTICLE_STATUSES.PUBLISHED
      ) {
        return { ok: false, code: "INVALID_TRANSITION" };
      }
      if (currentStatus === ARTICLE_STATUSES.PUBLISHED && !canPublish) {
        return { ok: false, code: "FORBIDDEN" };
      }
      return {
        ok: true,
        code: "ALLOWED",
        nextStatus: ARTICLE_STATUSES.ARCHIVED,
        auditAction: "ARTICLE_ARCHIVED",
        updatesPublishedAt: "KEEP",
      };
    }

    default:
      return { ok: false, code: "INVALID_TRANSITION" };
  }
}

/**
 * Lists valid transition actions available in the UI for a given actor and article status.
 * @param {{ userId?: string | null, roles?: unknown } | null | undefined} actor
 * @param {string} currentStatus
 * @returns {string[]}
 */
export function availableEditorialActions(actor, currentStatus) {
  return Object.values(EDITORIAL_ACTIONS).filter(
    (act) => evaluateEditorialTransition(actor, currentStatus, act).ok
  );
}
