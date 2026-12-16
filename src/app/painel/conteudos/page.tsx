import type { Metadata } from "next";
import Link from "next/link";
import { requirePermissionPage } from "@/server/auth/guards";
import { PERMISSIONS } from "@/modules/access/policy.mjs";
import { listEditorialArticles } from "@/modules/content/editorial-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { ArticleStatusBadge } from "@/components/editorial/status-badge";
import type { ArticleStatusName } from "@/modules/content/workflow.mjs";

export const metadata: Metadata = {
  title: "Conteúdos editoriais",
};

const STATUS_TABS: Array<{ value: ArticleStatusName | ""; label: string }> = [
  { value: "", label: "Todos" },
  { value: "DRAFT", label: "Rascunhos" },
  { value: "IN_REVIEW", label: "Em revisão" },
  { value: "PUBLISHED", label: "Publicados" },
  { value: "ARCHIVED", label: "Arquivados" },
];

function formatDateTimePtBr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export default async function PainelConteudosPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  await requirePermissionPage(PERMISSIONS.CONTENT_WRITE);

  const params = await searchParams;
  const rawStatus = (params.status ?? "").trim().toUpperCase();
  const validTab = STATUS_TABS.find((t) => t.value === rawStatus);
  const activeFilter = (validTab?.value || "") as ArticleStatusName | "";

  const articles = await listEditorialArticles(activeFilter || null);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Conteúdo e presença"
        title="Conteúdos educativos"
        description="Gerencie rascunhos estruturados, revisão clínica e artigos publicados no blog institucional."
        actions={
          <Link href="/painel/conteudos/novo" className="button">
            + Novo rascunho
          </Link>
        }
      />

      <nav aria-label="Filtrar artigos por estado editorial">
        <div className="category-pills">
          {STATUS_TABS.map((tab) => {
            const isCurrent = tab.value === activeFilter;
            const href = tab.value
              ? `/painel/conteudos?status=${tab.value}`
              : "/painel/conteudos";
            return (
              <Link
                key={tab.label}
                href={href}
                className="category-pill"
                aria-current={isCurrent ? "true" : undefined}
              >
                {tab.label}
              </Link>
            );
          })}
        </div>
      </nav>

      {articles.length === 0 ? (
        <section className="panel" role="status">
          <h2 style={{ fontSize: "var(--text-lg)" }}>Nenhum artigo neste filtro</h2>
          <p className="muted" style={{ marginTop: "var(--space-2)" }}>
            Não há conteúdos registrados para o estado selecionado. Crie um novo rascunho ou limpe
            o filtro de estado.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", marginTop: "var(--space-4)" }}>
            <Link href="/painel/conteudos/novo" className="button">
              Criar primeiro rascunho
            </Link>
            {activeFilter && (
              <Link href="/painel/conteudos" className="button button-secondary">
                Ver todos os estados
              </Link>
            )}
          </div>
        </section>
      ) : (
        <section aria-label="Lista de artigos editoriais" className="editorial-list">
          {articles.map((article) => (
            <article key={article.id} className="editorial-row">
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", minWidth: 0 }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                  <ArticleStatusBadge status={article.status} />
                  <span className="eyebrow">{article.category}</span>
                </div>
                <h2 style={{ fontSize: "var(--text-lg)" }}>{article.title}</h2>
                <p style={{ color: "var(--color-ink-secondary)" }}>{article.summary}</p>
                <p className="muted">
                  Slug: <code>{article.slug}</code> • {article.blocksCount} bloco(s) • Versão{" "}
                  {article.version} • Atualizado em {formatDateTimePtBr(article.updatedAt)}
                </p>
              </div>

              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)", flexShrink: 0 }}>
                {article.status === "PUBLISHED" && (
                  <Link href={`/blog/${article.slug}`} className="button button-secondary">
                    Ver no blog
                  </Link>
                )}
                <Link href={`/painel/conteudos/${article.id}`} className="button">
                  {article.status === "DRAFT" ? "Editar rascunho" : "Gerenciar estado"}
                </Link>
              </div>
            </article>
          ))}
        </section>
      )}
    </>
  );
}
