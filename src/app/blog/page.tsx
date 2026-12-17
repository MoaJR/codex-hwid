import type { Metadata } from "next";
import Link from "next/link";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { SiteIcon } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";
import { listPublicArticles, listPublicCategories } from "@/modules/content/repository";
import { normalizeSearchText } from "@/modules/content/publication.mjs";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Conteúdos educativos",
  description:
    "Artigos informativos sobre saúde mental, preparação para consulta e acompanhamento psiquiátrico.",
};

function formatDatePtBr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default async function BlogIndexPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; categoria?: string }>;
}) {
  const resolved = await searchParams;
  const query = typeof resolved.q === "string" ? resolved.q.trim().slice(0, 120) : "";
  const category =
    typeof resolved.categoria === "string" ? resolved.categoria.trim().slice(0, 80) : "";

  const [articles, categories] = await Promise.all([
    listPublicArticles({ query: query || null, category: category || null }),
    listPublicCategories(),
  ]);

  return (
    <PublicSiteShell>
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <span className="eyebrow eyebrow-pill">
            <span className="eyebrow-dot" aria-hidden="true" />
            Leituras e psicoeducação
          </span>
          <h1>Conteúdos educativos</h1>
          <p className="lead">
            Textos claros e responsáveis para apoiar a compreensão sobre saúde mental, sono, rotina
            e acompanhamento psiquiátrico.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="filter-bar">
            <form
              method="get"
              action="/blog"
              role="search"
              aria-label="Buscar artigos educativos"
              style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", flex: 1, maxWidth: "520px" }}
            >
              <div className="field" style={{ flex: "1 1 240px" }}>
                <label htmlFor="busca-blog" className="field-label">
                  Buscar por tema ou palavra-chave
                </label>
                <input
                  id="busca-blog"
                  name="q"
                  type="search"
                  defaultValue={query}
                  className="field-input"
                  placeholder="Ex.: consulta, sono, acompanhamento"
                />
              </div>
              {category && <input type="hidden" name="categoria" value={category} />}
              <div style={{ display: "flex", alignItems: "flex-end", gap: "var(--space-2)" }}>
                <button type="submit" className="button">
                  <SiteIcon name="search" className="site-icon-sm" />
                  <span>Buscar</span>
                </button>
                {(query || category) && (
                  <Link href="/blog" className="button button-secondary">
                    Limpar
                  </Link>
                )}
              </div>
            </form>

            <nav aria-label="Filtrar por categoria">
              <div className="category-pills">
                <Link
                  href={query ? `/blog?q=${encodeURIComponent(query)}` : "/blog"}
                  className="category-pill"
                  aria-current={!category ? "true" : undefined}
                >
                  Todas
                </Link>
                {categories.map((cat) => {
                  const active =
                    Boolean(category) &&
                    normalizeSearchText(category) === normalizeSearchText(cat);
                  const params = new URLSearchParams();
                  params.set("categoria", cat);
                  if (query) params.set("q", query);
                  return (
                    <Link
                      key={cat}
                      href={`/blog?${params.toString()}`}
                      className="category-pill"
                      aria-current={active ? "true" : undefined}
                    >
                      {cat}
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>

          {articles.length === 0 ? (
            <div className="panel" role="status">
              <h2>Nenhum artigo encontrado</h2>
              <p style={{ color: "var(--color-ink-secondary)", marginTop: "var(--space-2)" }}>
                Não encontramos publicações correspondentes aos filtros selecionados. Tente buscar
                por outro termo ou visualizar todas as categorias.
              </p>
              <div style={{ marginTop: "var(--space-4)" }}>
                <Link href="/blog" className="button button-secondary">
                  Ver todos os artigos
                </Link>
              </div>
            </div>
          ) : (
            <div className="cards-grid cards-grid-3">
              {articles.map((article) => (
                <article key={article.slug} className="feature-card feature-card-interactive">
                  <div className="feature-card-top">
                    <span className="eyebrow">{article.category}</span>
                    <span className="icon-chip icon-chip-serene">
                      <SiteIcon name="book" />
                    </span>
                  </div>
                  <h2 style={{ fontSize: "var(--text-lg)" }}>{article.title}</h2>
                  <p style={{ color: "var(--color-ink-secondary)" }}>{article.summary}</p>
                  <div className="feature-card-footer">
                    <span className="feature-card-meta" style={{ marginBottom: "var(--space-2)" }}>
                      <SiteIcon name="clock" className="site-icon-sm" />
                      <span>
                        {formatDatePtBr(article.publishedAt)} • {article.readingMinutes} min de leitura
                      </span>
                    </span>
                    <div>
                      <Link href={`/blog/${article.slug}`} className="inline-action-link">
                        <span>Ler artigo completo</span>
                        <SiteIcon name="arrow-right" className="inline-action-arrow" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </section>
    </PublicSiteShell>
  );
}
