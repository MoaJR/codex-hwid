import React from "react";

/**
 * Skeleton de carregamento exibido dentro da casca autenticada enquanto o
 * Server Component da rota resolve os dados. Mantém a altura estável para
 * evitar layout shift, reserva a região com `role="status"` + `aria-busy`
 * e anuncia o carregamento a leitores de tela. Os blocos visuais são
 * decorativos (`aria-hidden`), sem headings, para não competir com o h1 da página.
 */
export function PanelLoadingSkeleton() {
  return (
    <div className="panel-loading" role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">Carregando conteúdo do painel...</span>

      <div className="panel-skeleton-header" aria-hidden="true">
        <span className="panel-skeleton-line panel-skeleton-line-sm" />
        <span className="panel-skeleton-line panel-skeleton-line-lg" />
        <span className="panel-skeleton-line panel-skeleton-line-md" />
      </div>

      <div className="panel-skeleton-grid" aria-hidden="true">
        <div className="panel-skeleton-card" />
        <div className="panel-skeleton-card" />
        <div className="panel-skeleton-card" />
        <div className="panel-skeleton-card" />
      </div>

      <div className="panel-skeleton-block" aria-hidden="true" />
    </div>
  );
}
