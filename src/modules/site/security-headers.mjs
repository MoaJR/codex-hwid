/**
 * Cabeçalhos de segurança HTTP aplicados a todas as rotas pelo `next.config.mjs`.
 *
 * Política pura (sem Next, sem banco) para ser testável com `node --test`.
 * - Desenvolvimento libera somente `'unsafe-eval'` e WebSocket para o hot reload.
 * - Produção não recebe essas exceções.
 * - HSTS só é enviado em deploy de produção (`VERCEL_ENV === "production"`):
 *   em `localhost`/preview o cabeçalho prendesse o navegador à origem HTTP.
 */

/** @param {{ isDev?: boolean }} [options] */
export function buildContentSecurityPolicy(options = {}) {
  const isDev = options.isDev === true;

  return [
    "default-src 'self'",
    isDev ? "script-src 'self' 'unsafe-inline' 'unsafe-eval'" : "script-src 'self' 'unsafe-inline'",
    "style-src 'self' 'unsafe-inline'",
    "font-src 'self' data:",
    "img-src 'self' data: blob:",
    isDev ? "connect-src 'self' ws: wss:" : "connect-src 'self'",
    "frame-ancestors 'none'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
}

/** 2 anos, sem `includeSubDomains` e sem `preload` (evita efeito irreversível). */
export const HSTS_MAX_AGE_SECONDS = 63_072_000;
export const HSTS_HEADER_VALUE = `max-age=${HSTS_MAX_AGE_SECONDS}`;

export const PERMISSIONS_POLICY_VALUE =
  "camera=(), microphone=(), geolocation=(), payment=(), usb=()";

/**
 * Monta a lista de cabeçalhos de segurança na ordem estável esperada pelo Next.
 * @param {{ isDev?: boolean, isProductionDeployment?: boolean }} [options]
 * @returns {Array<{ key: string, value: string }>}
 */
export function buildSecurityHeaders(options = {}) {
  const isDev = options.isDev === true;
  const isProductionDeployment = options.isProductionDeployment === true;

  /** @type {Array<{ key: string, value: string }>} */
  const headers = [
    { key: "Content-Security-Policy", value: buildContentSecurityPolicy({ isDev }) },
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
    { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
    { key: "Permissions-Policy", value: PERMISSIONS_POLICY_VALUE },
  ];

  if (isProductionDeployment) {
    headers.push({ key: "Strict-Transport-Security", value: HSTS_HEADER_VALUE });
  }

  return headers;
}
