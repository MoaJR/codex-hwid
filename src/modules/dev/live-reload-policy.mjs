const IGNORED_TOP_DIRS = new Set([
  ".git",
  ".next",
  "node_modules",
  "test-results",
  "playwright-report",
  "blob-report",
  "docs",
  "tests",
  "scripts",
]);

const ACTION_PRIORITY = {
  hmr: 1,
  refresh: 2,
  reload: 3,
};

export function normalizeWatchedRelativePath(rawPath) {
  if (typeof rawPath !== "string") return "";
  return rawPath
    .replace(/\\/g, "/")
    .replace(/^\.\/+/, "")
    .replace(/^\/+/, "")
    .trim();
}

export function shouldIgnoreDevWatchPath(rawPath) {
  const normalized = normalizeWatchedRelativePath(rawPath);
  if (!normalized) return true;

  const segments = normalized.split("/").filter(Boolean);
  if (segments.length === 0) return true;

  const first = segments[0];
  if (first && IGNORED_TOP_DIRS.has(first)) {
    return true;
  }

  for (const seg of segments) {
    if (seg.startsWith(".env")) return true;
    if (seg === ".DS_Store") return true;
  }

  const base = segments[segments.length - 1] ?? "";
  if (
    base.endsWith("~") ||
    base.endsWith(".swp") ||
    base.endsWith(".swo") ||
    base.endsWith(".tmp") ||
    base.endsWith(".lock") ||
    base.endsWith(".tsbuildinfo") ||
    base.includes(".tmp.")
  ) {
    return true;
  }

  return false;
}

export function hasUseClientHeader(fileHead) {
  if (typeof fileHead !== "string" || fileHead.length === 0) return false;
  const stripped = fileHead
    .replace(/^\uFEFF/, "")
    .replace(/^\s*(?:\/\/[^\n]*\n|\/\*[\s\S]*?\*\/\s*)*/, "")
    .trimStart();
  return /^["']use client["']\s*;?/.test(stripped);
}

/**
 * Classifies a project-relative file change into a browser update strategy:
 * - "reload": full window reload (APIs, server services, domain .mjs, public assets, Prisma, Next config)
 * - "refresh": App Router RSC soft refresh (Server Components, static config/content)
 * - "hmr": handled natively by Turbopack/Webpack Fast Refresh (Client Components, CSS), with iframe fallback
 * - null: ignored path
 */
export function classifyDevWatchAction(rawPath, options = {}) {
  const normalized = normalizeWatchedRelativePath(rawPath);
  if (shouldIgnoreDevWatchPath(normalized)) {
    return null;
  }

  if (
    normalized === "next.config.mjs" ||
    normalized === "next.config.js" ||
    normalized === "next.config.ts" ||
    normalized.startsWith("prisma/") ||
    normalized.startsWith("public/") ||
    normalized.startsWith("src/app/api/") ||
    normalized.startsWith("src/server/") ||
    normalized.startsWith("src/modules/") ||
    normalized.startsWith("src/providers/")
  ) {
    return "reload";
  }

  if (normalized.endsWith(".css")) {
    return "hmr";
  }

  if (normalized.startsWith("src/components/")) {
    return "hmr";
  }

  if (normalized.startsWith("src/config/") || normalized.startsWith("src/content/")) {
    return "refresh";
  }

  if (normalized.startsWith("src/styles/")) {
    return "hmr";
  }

  if (normalized.startsWith("src/app/")) {
    if (options.hasUseClientDirective) {
      return "hmr";
    }
    return "refresh";
  }

  return null;
}

export function mergeDevReloadActions(currentAction, nextAction) {
  if (!nextAction) return currentAction ?? null;
  if (!currentAction) return nextAction;
  const currentRank = ACTION_PRIORITY[currentAction] ?? 0;
  const nextRank = ACTION_PRIORITY[nextAction] ?? 0;
  return nextRank >= currentRank ? nextAction : currentAction;
}
