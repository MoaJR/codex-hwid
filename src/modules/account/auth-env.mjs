const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Trims surrounding whitespace and strips a single pair of matching outer quotes
 * (common when pasting values from .env examples into dashboard UIs).
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function cleanEnvValue(raw) {
  if (typeof raw !== "string") return "";
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * @param {string} hostname
 * @returns {boolean}
 */
export function isLoopbackHostname(hostname) {
  if (typeof hostname !== "string") return false;
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

/**
 * @param {unknown} rawUrl
 * @returns {boolean}
 */
export function isDatabaseUrlConfigured(rawUrl) {
  const cleaned = cleanEnvValue(rawUrl);
  return /^(postgres(ql)?|prisma\+postgres):\/\//i.test(cleaned);
}

/**
 * Returns the sanitized BETTER_AUTH_SECRET string for internal server-only consumers.
 * Never include this value in logs, responses, or diagnostic payloads.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {string}
 */
export function getNormalizedAuthSecret(env = process.env) {
  return cleanEnvValue(env?.BETTER_AUTH_SECRET);
}

/**
 * Evaluates authentication environment readiness returning exclusively safe booleans
 * and the public canonical origin (never secret values, lengths, or DB hosts).
 *
 * @param {Record<string, string | undefined>} [env]
 */
export function evaluateAuthEnvironment(env = process.env) {
  const cleanedEnabled = cleanEnvValue(env?.AUTH_ENABLED).toLowerCase();
  const enabledFlag = cleanedEnabled === "true" || cleanedEnabled === "1";
  const databaseConfigured = isDatabaseUrlConfigured(env?.DATABASE_URL);

  const normalizedSecret = getNormalizedAuthSecret(env);
  const secretValid =
    normalizedSecret.length >= 32 &&
    !normalizedSecret.includes("GERE_UMA_CHAVE") &&
    !normalizedSecret.includes("COLE_AQUI");

  let baseUrlValid = false;
  let baseUrlLoopback = false;
  let canonicalOrigin = null;
  const rawBaseUrl = cleanEnvValue(env?.BETTER_AUTH_URL);

  if (rawBaseUrl) {
    try {
      const parsed = new URL(rawBaseUrl);
      const isLoop = isLoopbackHostname(parsed.hostname);
      const isHttps = parsed.protocol === "https:";
      const isLocalHttp = parsed.protocol === "http:" && isLoop;

      if (
        (isHttps || isLocalHttp) &&
        (parsed.pathname === "" || parsed.pathname === "/") &&
        !parsed.username &&
        !parsed.password
      ) {
        baseUrlValid = true;
        baseUrlLoopback = isLoop;
        canonicalOrigin = parsed.origin;
      }
    } catch {
      baseUrlValid = false;
    }
  }

  return {
    enabledFlag,
    databaseConfigured,
    secretValid,
    baseUrlValid,
    baseUrlLoopback,
    canonicalOrigin,
    ready: enabledFlag && databaseConfigured && secretValid && baseUrlValid,
  };
}
