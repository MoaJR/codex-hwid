import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  PUBLIC_STATIC_PATHS,
  ROBOTS_DISALLOW_PATHS,
  buildPublicSitemapEntries,
  normalizeSiteOrigin,
  resolvePublicSiteOrigin,
} from "../src/modules/site/public-discovery.mjs";
import {
  HSTS_HEADER_VALUE,
  HSTS_MAX_AGE_SECONDS,
  buildContentSecurityPolicy,
  buildSecurityHeaders,
} from "../src/modules/site/security-headers.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

test("origem pública: aceita HTTPS canônico, recusa valores inválidos e nunca publica localhost em Produção", () => {
  assert.equal(
    resolvePublicSiteOrigin({
      NODE_ENV: "production",
      BETTER_AUTH_URL: "https://drdouglasvaz.example",
    }),
    "https://drdouglasvaz.example"
  );
  assert.equal(
    resolvePublicSiteOrigin({
      NODE_ENV: "production",
      BETTER_AUTH_URL: '"https://drdouglasvaz.example/"',
    }),
    "https://drdouglasvaz.example"
  );
  assert.equal(resolvePublicSiteOrigin({ NODE_ENV: "production" }), null);
  assert.equal(
    resolvePublicSiteOrigin({
      NODE_ENV: "production",
      BETTER_AUTH_URL: "http://drdouglasvaz.example",
    }),
    null
  );
  assert.equal(resolvePublicSiteOrigin({ NODE_ENV: "development" }), "http://localhost:3000");
  assert.equal(
    resolvePublicSiteOrigin({
      NODE_ENV: "development",
      BETTER_AUTH_URL: "http://127.0.0.1:3000",
    }),
    "http://127.0.0.1:3000"
  );

  assert.equal(normalizeSiteOrigin("https://example.com/extra"), null);
  assert.equal(normalizeSiteOrigin("javascript:alert(1)"), null);
  assert.equal(normalizeSiteOrigin(""), null);
  assert.equal(normalizeSiteOrigin(null), null);
});

test("sitemap: publica apenas rotas institucionais e artigos já publicados, sem duplicar ou expor rotas privadas", () => {
  const now = new Date("2026-12-17T12:00:00.000Z");
  const entries = buildPublicSitemapEntries({
    origin: "https://drdouglasvaz.example",
    now,
    articles: [
      { slug: "Artigo-Publicado", publishedAt: "2026-12-01T10:00:00.000Z" },
      { slug: "artigo-publicado", publishedAt: "2026-12-02T10:00:00.000Z" },
      { slug: "artigo-futuro", publishedAt: "2027-01-05T10:00:00.000Z" },
      { slug: "", publishedAt: "2026-12-01T10:00:00.000Z" },
      { slug: "sem-data", publishedAt: null },
      { slug: "slug-invalido?x=1", publishedAt: "2026-12-01T10:00:00.000Z" },
    ],
  });

  const urls = entries.map((entry) => entry.url);
  assert.ok(urls.includes("https://drdouglasvaz.example/"));
  assert.ok(urls.includes("https://drdouglasvaz.example/blog"));
  assert.ok(urls.includes("https://drdouglasvaz.example/blog/artigo-publicado"));
  assert.equal(
    urls.filter((url) => url.endsWith("/blog/artigo-publicado")).length,
    1,
    "artigos duplicados não podem gerar duas entradas"
  );
  assert.equal(urls.some((url) => url.includes("artigo-futuro")), false);
  assert.equal(urls.some((url) => url.includes("sem-data")), false);
  assert.equal(urls.some((url) => url.includes("slug-invalido")), false);
  assert.equal(
    urls.some((url) => /\/(painel|api|login|primeiro-acesso)/.test(url)),
    false,
    "sitemap não pode expor rota autenticada, API ou ativação inicial"
  );
  assert.equal(entries.length, PUBLIC_STATIC_PATHS.length + 1);

  const blogEntry = entries.find((entry) => entry.url.endsWith("/blog/artigo-publicado"));
  assert.equal(blogEntry?.lastModified, "2026-12-01T10:00:00.000Z");

  assert.deepEqual(buildPublicSitemapEntries({ origin: "not-a-url", articles: [] }), []);
  assert.deepEqual(buildPublicSitemapEntries({}), []);

  for (const routePath of PUBLIC_STATIC_PATHS) {
    assert.equal(
      /\/(painel|api|login|primeiro-acesso)/.test(routePath),
      false,
      `rota privada não pode estar em PUBLIC_STATIC_PATHS: ${routePath}`
    );
  }
});

test("robots.txt e sitemap.xml usam a política pura e nunca acessam Prisma diretamente", () => {
  const robotsSource = read("src/app/robots.ts");
  assert.match(robotsSource, /ROBOTS_DISALLOW_PATHS/);
  assert.match(robotsSource, /resolvePublicSiteOrigin/);
  assert.match(robotsSource, /export const dynamic = "force-dynamic"/);
  assert.match(robotsSource, /sitemap: `\$\{origin\}\/sitemap\.xml`/);

  for (const blocked of ["/painel", "/api/", "/login", "/primeiro-acesso"]) {
    assert.ok(ROBOTS_DISALLOW_PATHS.includes(blocked), `robots.txt deve bloquear ${blocked}`);
  }

  const sitemapSource = read("src/app/sitemap.ts");
  assert.match(sitemapSource, /listPublicArticles/);
  assert.match(sitemapSource, /buildPublicSitemapEntries/);
  assert.match(sitemapSource, /export const dynamic = "force-dynamic"/);
  assert.match(
    sitemapSource,
    /try\s*\{[\s\S]*?\}\s*catch/,
    "falha de banco deve ser tratada sem derrubar o sitemap"
  );
  assert.doesNotMatch(
    sitemapSource,
    /prisma/i,
    "sitemap usa o repositório público, não Prisma direto"
  );
});

test("home pública usa a mesma fonte de conteúdo do blog e tem estado vazio explícito", () => {
  const home = read("src/app/page.tsx");

  assert.match(home, /export const dynamic = "force-dynamic"/);
  assert.match(
    home,
    /import \{ listPublicArticles \} from "@\/modules\/content\/repository"/,
    "home deve ler os artigos pelo repositório público (mesma fonte de /blog, sitemap e /api/articles)"
  );
  assert.match(home, /listPublicArticles\(\)/);
  assert.match(home, /\.slice\(0, 3\)/, "home exibe no máximo três artigos em destaque");
  assert.doesNotMatch(
    home,
    /SEED_ARTICLES|filterPublicArticles/,
    "home não pode voltar a ler os seeds estáticos direto, ignorando o CMS"
  );
  assert.doesNotMatch(home, /prisma/i, "home usa o repositório público, não Prisma direto");
  assert.match(
    home,
    /featuredArticles\.length === 0/,
    "home precisa de estado vazio explícito quando não há artigo publicado"
  );
  assert.match(home, /role="status"/);
  assert.match(home, /Nenhum conteúdo publicado no momento/);
});

test("cabeçalhos de segurança preservam CSP/isolamento e só enviam HSTS em produção", () => {
  const toMap = (headers) => Object.fromEntries(headers.map((header) => [header.key, header.value]));

  const devMap = toMap(buildSecurityHeaders({ isDev: true, isProductionDeployment: false }));
  const previewMap = toMap(buildSecurityHeaders({ isDev: false, isProductionDeployment: false }));
  const prodMap = toMap(buildSecurityHeaders({ isDev: false, isProductionDeployment: true }));

  for (const [label, map] of [
    ["desenvolvimento", devMap],
    ["preview", previewMap],
    ["produção", prodMap],
  ]) {
    for (const key of [
      "Content-Security-Policy",
      "X-Content-Type-Options",
      "X-Frame-Options",
      "Referrer-Policy",
      "Cross-Origin-Opener-Policy",
      "Permissions-Policy",
    ]) {
      assert.ok(map[key], `cabeçalho ${key} ausente em ${label}`);
    }
    assert.equal(map["X-Content-Type-Options"], "nosniff");
    assert.equal(map["X-Frame-Options"], "DENY");
    assert.equal(map["Referrer-Policy"], "strict-origin-when-cross-origin");
    assert.match(map["Content-Security-Policy"], /default-src 'self'/);
    assert.match(map["Content-Security-Policy"], /frame-ancestors 'none'/);
    assert.match(map["Permissions-Policy"], /camera=\(\), microphone=\(\), geolocation=\(\)/);
  }

  assert.equal(
    devMap["Strict-Transport-Security"],
    undefined,
    "HSTS não pode ser enviado em desenvolvimento (prenderia o navegador ao localhost)"
  );
  assert.equal(
    previewMap["Strict-Transport-Security"],
    undefined,
    "HSTS não pode ser enviado em preview"
  );
  assert.equal(prodMap["Strict-Transport-Security"], HSTS_HEADER_VALUE);
  assert.match(prodMap["Strict-Transport-Security"], /^max-age=\d+$/);
  assert.doesNotMatch(
    prodMap["Strict-Transport-Security"],
    /includeSubDomains|preload/i,
    "HSTS sem includeSubDomains/preload para não ser irreversível"
  );
  assert.ok(
    HSTS_MAX_AGE_SECONDS >= 31_536_000,
    "HSTS deve cobrir ao menos um ano"
  );
  assert.equal(buildSecurityHeaders({ isDev: false, isProductionDeployment: true }).length, 7);

  // CSP: desenvolvimento libera unsafe-eval/WebSocket; produção não.
  assert.match(devMap["Content-Security-Policy"], /'unsafe-eval'/);
  assert.match(devMap["Content-Security-Policy"], /connect-src 'self' ws: wss:/);
  assert.doesNotMatch(prodMap["Content-Security-Policy"], /unsafe-eval/);
  assert.match(prodMap["Content-Security-Policy"], /connect-src 'self'(;|$)/);
  assert.equal(
    buildContentSecurityPolicy({ isDev: false }),
    prodMap["Content-Security-Policy"]
  );
});

test("next.config.mjs aplica o módulo puro e gateia HSTS por VERCEL_ENV de produção", () => {
  const nextConfig = read("next.config.mjs");

  assert.match(
    nextConfig,
    /import \{ buildSecurityHeaders \} from "\.\/src\/modules\/site\/security-headers\.mjs"/
  );
  assert.match(
    nextConfig,
    /isProductionDeployment:\s*process\.env\.VERCEL_ENV === "production"/,
    "HSTS depende do deploy de produção da Vercel"
  );
  assert.doesNotMatch(
    nextConfig,
    /Strict-Transport-Security/,
    "o cabeçalho HSTS vive no módulo puro, sem duplicação no config"
  );
});

test("estados explícitos de carregamento do painel: skeletons acessíveis, estáveis e sem headings", () => {
  const loadingFiles = [
    "src/app/painel/agenda/loading.tsx",
    "src/app/painel/acompanhamento/loading.tsx",
    "src/app/painel/administracao/loading.tsx",
    "src/app/painel/conta/loading.tsx",
    "src/app/painel/documentos/loading.tsx",
    "src/app/painel/documentos-emitidos/loading.tsx",
    "src/app/painel/pacientes/loading.tsx",
    "src/app/painel/(inicio)/loading.tsx",
    "src/app/painel/conteudos/(lista)/loading.tsx",
  ];

  for (const relativePath of loadingFiles) {
    const source = read(relativePath);
    assert.match(
      source,
      /PanelLoadingSkeleton/,
      `${relativePath} deve reutilizar o skeleton compartilhado`
    );
    assert.doesNotMatch(
      source,
      /["']use client["']/,
      `${relativePath} deve permanecer Server Component`
    );
  }

  // Nenhum boundary de loading pode envolver /painel/conteudos/[id]: o streaming
  // transformaria o notFound() do artigo inexistente em resposta 200.
  for (const ancestorBoundary of [
    "src/app/loading.tsx",
    "src/app/painel/loading.tsx",
    "src/app/painel/conteudos/loading.tsx",
  ]) {
    assert.equal(
      fs.existsSync(path.join(ROOT, ancestorBoundary)),
      false,
      `${ancestorBoundary} não pode existir sem revisar o status 404 de /painel/conteudos/[id]`
    );
  }

  // O skeleton de /painel e /painel/conteudos vive em route groups próprios:
  // a URL não muda, as páginas antigas deixam de existir (evita conflito de rota)
  // e nenhum loading.tsx pode ser criado dentro de /painel/conteudos/[id].
  assert.equal(
    fs.existsSync(path.join(ROOT, "src/app/painel/page.tsx")),
    false,
    "a Visão geral deve ficar em route group próprio para o loading não vazar para conteudos/[id]"
  );
  assert.equal(
    fs.existsSync(path.join(ROOT, "src/app/painel/conteudos/page.tsx")),
    false,
    "a lista editorial deve ficar em route group próprio para o loading não vazar para [id]"
  );
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/painel/(inicio)/page.tsx")));
  assert.ok(fs.existsSync(path.join(ROOT, "src/app/painel/conteudos/(lista)/page.tsx")));

  const articleSegmentDir = path.join(ROOT, "src/app/painel/conteudos/[id]");
  const loadingUnderArticle = (function collect(dir) {
    const found = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) found.push(...collect(full));
      else if (entry.name === "loading.tsx") found.push(full);
    }
    return found;
  })(articleSegmentDir);
  assert.deepEqual(
    loadingUnderArticle,
    [],
    "nenhum loading.tsx pode existir em /painel/conteudos/[id]: o 404 real do artigo inexistente seria perdido"
  );

  const skeleton = read("src/components/dashboard/panel-loading.tsx");
  assert.doesNotMatch(skeleton, /["']use client["']/);
  assert.match(skeleton, /role="status"/);
  assert.match(skeleton, /aria-busy="true"/);
  assert.match(skeleton, /aria-live="polite"/);
  assert.match(skeleton, /aria-hidden="true"/);
  assert.match(skeleton, /Carregando conteúdo do painel/);
  assert.doesNotMatch(skeleton, /<h1/, "skeleton não pode competir com o heading da página");

  const globals = read("src/app/globals.css");
  assert.match(globals, /\.panel-loading\s*\{/);
  assert.match(globals, /@keyframes panel-skeleton-pulse/);
  assert.match(
    globals,
    /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation-duration:\s*0\.01ms !important;/,
    "animação do skeleton deve respeitar prefers-reduced-motion"
  );
});

test("contorno de erro global das páginas públicas é seguro e reutiliza a casca institucional", () => {
  const errorBoundary = read("src/app/error.tsx");
  assert.match(errorBoundary, /^"use client";/);
  assert.match(errorBoundary, /<SiteShell>/);
  assert.match(errorBoundary, /role="alert"/);
  assert.match(errorBoundary, /\breset\b/);
  assert.match(errorBoundary, /Tentar novamente/);
  assert.doesNotMatch(
    errorBoundary,
    /error\.message|error\.stack|\{error\}/,
    "contorno de erro não pode expor detalhes internos"
  );
  assert.doesNotMatch(errorBoundary, /dangerouslySetInnerHTML/);
});

test("breadcrumb do painel é landmark navegável, sem quebra de linha e com indicador aria-current", () => {
  const shell = read("src/components/dashboard/app-shell.tsx");
  assert.match(shell, /<nav className="app-breadcrumb" aria-label="Localização atual">/);
  assert.match(shell, /className="app-breadcrumb-current" aria-current="page"/);
  assert.doesNotMatch(shell, /<div className="app-breadcrumb"/);

  const globals = read("src/app/globals.css");
  assert.match(globals, /\.app-breadcrumb-link\s*\{[^}]*white-space:\s*nowrap;/);
  assert.match(globals, /\.app-breadcrumb-link\s*\{[^}]*flex-shrink:\s*0;/);
  assert.match(globals, /\.app-breadcrumb-current\s*\{[^}]*min-width:\s*0;/);
});

test("selo de desenvolvimento do Next.js fica desativado para não cobrir ações do painel", () => {
  const nextConfig = read("next.config.mjs");
  assert.match(nextConfig, /devIndicators:\s*false/);
});
