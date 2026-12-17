import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site/site-shell";
import { getPublicArticleBySlug, listPublicArticles } from "@/modules/content/repository";
import type { StaticBlockKind } from "@/content/articles";

export const dynamic = "force-dynamic";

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

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);
  if (!article) {
    return { title: "Artigo não encontrado" };
  }
  return {
    title: article.title,
    description: article.summary,
  };
}

function renderStructuredBlocks(
  blocks: Array<{ position: number; kind: StaticBlockKind; text: string }>
) {
  const nodes: React.ReactNode[] = [];
  let pendingListItems: Array<{ position: number; text: string }> = [];

  const flushList = (keyPrefix: string) => {
    if (pendingListItems.length === 0) return;
    nodes.push(
      <ul key={`list-${keyPrefix}`}>
        {pendingListItems.map((item) => (
          <li key={item.position}>{item.text}</li>
        ))}
      </ul>
    );
    pendingListItems = [];
  };

  for (const block of blocks) {
    if (block.kind === "LIST_ITEM") {
      pendingListItems.push({ position: block.position, text: block.text });
      continue;
    }

    flushList(String(block.position));

    if (block.kind === "HEADING") {
      nodes.push(<h2 key={block.position}>{block.text}</h2>);
    } else if (block.kind === "CALLOUT") {
      nodes.push(
        <div key={block.position} className="context-notice" role="note">
          <p>{block.text}</p>
        </div>
      );
    } else {
      nodes.push(<p key={block.position}>{block.text}</p>);
    }
  }

  flushList("end");
  return nodes;
}

export default async function BlogArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = await getPublicArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const related = (await listPublicArticles())
    .filter((item) => item.slug !== article.slug)
    .slice(0, 2);

  return (
    <SiteShell>
      <article>
        <header className="page-hero">
          <div className="container page-hero-inner">
            <Link href="/blog" className="inline-action-link">
              ← Voltar para conteúdos educativos
            </Link>
            <span className="eyebrow">{article.category}</span>
            <h1>{article.title}</h1>
            <p className="lead">{article.summary}</p>
            <p className="muted">
              Publicado em {formatDatePtBr(article.publishedAt)} • Tempo estimado de leitura:{" "}
              {article.readingMinutes} min
            </p>
          </div>
        </header>

        <section className="section">
          <div className="container">
            <div className="prose-stack">
              {renderStructuredBlocks(article.blocks)}

              {related.length > 0 && (
                <aside
                  aria-label="Leituras complementares"
                  style={{ marginTop: "var(--space-8)", paddingTop: "var(--space-8)", borderTop: "1px solid var(--color-border)" }}
                >
                  <h2 style={{ fontSize: "var(--text-xl)", marginBottom: "var(--space-4)" }}>
                    Continue lendo
                  </h2>
                  <div className="cards-grid cards-grid-2">
                    {related.map((item) => (
                      <div key={item.slug} className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                        <span className="eyebrow">{item.category}</span>
                        <h3>{item.title}</h3>
                        <Link href={`/blog/${item.slug}`} className="inline-action-link">
                          Ler artigo →
                        </Link>
                      </div>
                    ))}
                  </div>
                </aside>
              )}
            </div>
          </div>
        </section>
      </article>
    </SiteShell>
  );
}
