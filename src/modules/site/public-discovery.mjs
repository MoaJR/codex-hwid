import { evaluateAuthEnvironment } from "../account/auth-env.mjs";

/**
 * Rotas públicas indexáveis do site institucional.
 * Nunca inclui rotas autenticadas, APIs ou ativação inicial.
 */
export const PUBLIC_STATIC_PATHS = Object.freeze([
  "/",
  "/sobre",
  "/tratamentos",
  "/tratamentos/ansiedade",
  "/tratamentos/depressao",
  "/tratamentos/tdah-adultos",
  "/tratamentos/transtorno-bipolar",
  "/consulta-online",
  "/agendar",
  "/contato",
  "/privacidade",
  "/blog",
]);

/**
 * Caminhos bloqueados para rastreadores (robots.txt).
 * A desindexação é apenas orientação de rastreamento; a autorização real
 * continua sendo negada no servidor por sessão e permissão.
 */
export const ROBOTS_DISALLOW_PATHS = Object.freeze([
  "/painel",
  "/api/",
  "/login",
  "/primeiro-acesso",
]);

const SITEMAP_PRIORITY = Object.freeze({
  "/": 1,
  "/agendar": 0.9,
  "/sobre": 0.8,
  "/tratamentos": 0.8,
  "/blog": 0.8,
  "/consulta-online": 0.7,
  "/contato": 0.7,
  "/privacidade": 0.3,
});

const SITEMAP_CHANGE_FREQUENCY = Object.freeze({
  "/": "weekly",
  "/blog": "weekly",
  "/agendar": "monthly",
  "/privacidade": "yearly",
});

/**
 * Valida uma origem pública `http(s)` e devolve a origem normalizada (sem barra final).
 * @param {unknown} rawOrigin
 * @returns {string | null}
 */
export function normalizeSiteOrigin(rawOrigin) {
  if (typeof rawOrigin !== "string") return null;
  const trimmed = rawOrigin.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    if (parsed.pathname !== "" && parsed.pathname !== "/") return null;
    if (parsed.search || parsed.hash || parsed.username || parsed.password) return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

/**
 * Resolve a origem canônica do site a partir do ambiente.
 * Usa `BETTER_AUTH_URL` (já validado com HTTPS ou loopback) e, fora de Produção,
 * cai para o servidor local. Em Produção sem origem válida devolve `null`,
 * e o sitemap não é publicado com URLs incorretas.
 *
 * @param {Record<string, string | undefined>} [env]
 * @returns {string | null}
 */
export function resolvePublicSiteOrigin(env = process.env) {
  const evaluation = evaluateAuthEnvironment(env);
  if (evaluation.baseUrlValid && evaluation.canonicalOrigin) {
    return normalizeSiteOrigin(evaluation.canonicalOrigin);
  }
  if (env?.NODE_ENV !== "production") {
    return "http://localhost:3000";
  }
  return null;
}

/**
 * Monta as entradas do sitemap com allowlist de rotas públicas e artigos publicados.
 * Entradas só são geradas com origem absoluta válida; nunca expõe rascunhos,
 * artigos futuros, APIs ou o painel autenticado.
 *
 * @param {{
 *   origin?: unknown,
 *   articles?: ReadonlyArray<{ slug?: unknown, publishedAt?: unknown }>,
 *   now?: Date
 * }} [options]
 * @returns {Array<{
 *   url: string,
 *   lastModified?: string,
 *   changeFrequency: string,
 *   priority: number
 * }>}
 */
export function buildPublicSitemapEntries(options = {}) {
  const origin = normalizeSiteOrigin(options.origin);
  if (!origin) return [];

  const now = options.now instanceof Date ? options.now : new Date();
  const entries = PUBLIC_STATIC_PATHS.map((path) => ({
    url: `${origin}${path}`,
    changeFrequency: SITEMAP_CHANGE_FREQUENCY[path] ?? "monthly",
    priority: SITEMAP_PRIORITY[path] ?? 0.6,
  }));

  const seenSlugs = new Set();
  const articles = Array.isArray(options.articles) ? options.articles : [];
  for (const article of articles) {
    const rawSlug = article && typeof article.slug === "string" ? article.slug : "";
    const slug = rawSlug.trim().toLowerCase();
    if (!slug || slug.includes("/") || slug.includes("?") || slug.includes("#")) continue;
    if (seenSlugs.has(slug)) continue;

    const publishedAt =
      article && article.publishedAt ? new Date(article.publishedAt) : new Date(Number.NaN);
    if (Number.isNaN(publishedAt.getTime())) continue;
    if (publishedAt.getTime() > now.getTime()) continue;

    seenSlugs.add(slug);
    entries.push({
      url: `${origin}/blog/${slug}`,
      lastModified: publishedAt.toISOString(),
      changeFrequency: "monthly",
      priority: 0.6,
    });
  }

  return entries;
}
