"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { ExternalLink, FileEdit } from "lucide-react";
import type { EditorialArticleListItem } from "@/modules/content/editorial-store";
import type { ArticleStatusName } from "@/modules/content/workflow.mjs";
import { ArticleStatusBadge } from "@/components/editorial/status-badge";
import { DataTable } from "@/components/dashboard/data-table";
import { PanelTabs, type PanelTabOption } from "@/components/dashboard/panel-tabs";

type FilterTab = "ALL" | ArticleStatusName;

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

export function EditorialTableWorkspace({
  initialArticles,
  initialStatus,
}: {
  initialArticles: EditorialArticleListItem[];
  initialStatus: FilterTab;
}) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<FilterTab>(initialStatus);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  useEffect(() => {
    setActiveTab(initialStatus);
  }, [initialStatus]);

  const counts = useMemo(() => {
    const c = { ALL: initialArticles.length, DRAFT: 0, IN_REVIEW: 0, PUBLISHED: 0, ARCHIVED: 0 };
    for (const a of initialArticles) {
      c[a.status] += 1;
    }
    return c;
  }, [initialArticles]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const a of initialArticles) {
      if (a.category) set.add(a.category);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "pt-BR"));
  }, [initialArticles]);

  const tabs = useMemo<Array<PanelTabOption<FilterTab>>>(
    () => [
      { id: "ALL", label: "Todos", badge: counts.ALL },
      { id: "DRAFT", label: "Rascunhos", badge: counts.DRAFT },
      { id: "IN_REVIEW", label: "Em revisão", badge: counts.IN_REVIEW, alertBadge: true },
      { id: "PUBLISHED", label: "Publicados", badge: counts.PUBLISHED },
      { id: "ARCHIVED", label: "Arquivados", badge: counts.ARCHIVED },
    ],
    [counts]
  );

  const filteredArticles = useMemo(() => {
    const q = searchQuery
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");

    return initialArticles.filter((art) => {
      if (activeTab !== "ALL" && art.status !== activeTab) return false;
      if (categoryFilter !== "ALL" && art.category !== categoryFilter) return false;
      if (q) {
        const hay = `${art.title} ${art.slug} ${art.category} ${art.summary}`
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, "");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [initialArticles, activeTab, categoryFilter, searchQuery]);

  const handleTabChange = (next: FilterTab) => {
    setActiveTab(next);
    const nextUrl = next === "ALL" ? "/painel/conteudos" : `/painel/conteudos?status=${next}`;
    router.replace(nextUrl, { scroll: false });
  };

  const columns = useMemo<Array<ColumnDef<EditorialArticleListItem>>>(
    () => [
      {
        accessorKey: "title",
        header: "Artigo & Endereço",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.title}</span>
            <span className="data-table-cell-sub">
              <code>/{row.original.slug}</code> • {row.original.readingMinutes} min leitura
            </span>
          </div>
        ),
      },
      {
        accessorKey: "category",
        header: "Categoria",
        cell: ({ row }) => <span className="eyebrow">{row.original.category}</span>,
      },
      {
        accessorKey: "status",
        header: "Estado",
        cell: ({ row }) => <ArticleStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "blocksCount",
        header: "Estrutura",
        cell: ({ row }) => (
          <span className="muted">
            {row.original.blocksCount} bloco(s) • v{row.original.version}
          </span>
        ),
      },
      {
        accessorKey: "updatedAt",
        header: "Atualizado em",
        cell: ({ row }) => (
          <span className="muted">{formatDateTimePtBr(row.original.updatedAt)}</span>
        ),
      },
      {
        id: "actions",
        header: "Ações",
        enableSorting: false,
        cell: ({ row }) => {
          const art = row.original;
          return (
            <div className="action-cluster">
              <Link href={`/painel/conteudos/${art.id}`} className="button button-sm">
                <FileEdit className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>{art.status === "DRAFT" ? "Editar" : "Gerenciar"}</span>
              </Link>
              {art.status === "PUBLISHED" && (
                <Link href={`/blog/${art.slug}`} className="button button-secondary button-sm">
                  <ExternalLink className="site-icon-sm" aria-hidden="true" focusable="false" />
                  <span>Blog</span>
                </Link>
              )}
            </div>
          );
        },
      },
    ],
    []
  );

  return (
    <PanelTabs
      ariaLabel="Filtrar artigos por estado editorial"
      tabs={tabs}
      activeTab={activeTab}
      onChange={handleTabChange}
      layoutGroupId="editorial-status-tabs"
    >
      <DataTable
        caption="Lista de artigos editoriais do blog"
        data={filteredArticles}
        columns={columns}
        getRowId={(row) => row.id}
        initialSorting={[{ id: "updatedAt", desc: true }]}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchLabel="Buscar artigo por título, slug ou resumo"
        searchPlaceholder="Buscar por título, endereço (slug) ou resumo..."
        onRowClick={(art) => router.push(`/painel/conteudos/${art.id}`)}
        filterControls={
          <div className="field" style={{ minWidth: "200px" }}>
            <label htmlFor="filtro-editorial-categoria" className="field-label">
              Categoria
            </label>
            <select
              id="filtro-editorial-categoria"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="field-select"
            >
              <option value="ALL">Todas as categorias</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        }
        renderMobileCard={(art) => (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
            <div className="action-cluster" style={{ justifyContent: "space-between" }}>
              <ArticleStatusBadge status={art.status} />
              <span className="eyebrow">{art.category}</span>
            </div>
            <div className="data-table-cell-main">
              <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-md)" }}>
                {art.title}
              </strong>
              <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                <code>/{art.slug}</code> • {art.blocksCount} bloco(s) • v{art.version} •{" "}
                {formatDateTimePtBr(art.updatedAt)}
              </span>
            </div>
            <p className="muted">{art.summary}</p>
            <div className="action-cluster">
              <Link href={`/painel/conteudos/${art.id}`} className="button button-sm">
                {art.status === "DRAFT" ? "Editar rascunho" : "Gerenciar estado"}
              </Link>
              {art.status === "PUBLISHED" && (
                <Link href={`/blog/${art.slug}`} className="button button-secondary button-sm">
                  Ver no blog
                </Link>
              )}
            </div>
          </div>
        )}
        emptyTitle="Nenhum artigo encontrado para este filtro"
        emptyDescription="Limpe a busca, altere o estado editorial selecionado ou inicie um novo rascunho estruturado."
        emptyAction={
          <div className="action-cluster">
            <Link href="/painel/conteudos/novo" className="button">
              Criar novo rascunho
            </Link>
            {(activeTab !== "ALL" || categoryFilter !== "ALL" || searchQuery) && (
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  handleTabChange("ALL");
                  setCategoryFilter("ALL");
                  setSearchQuery("");
                }}
              >
                Limpar filtros
              </button>
            )}
          </div>
        }
      />
    </PanelTabs>
  );
}
