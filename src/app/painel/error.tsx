"use client";

import React from "react";
import Link from "next/link";

export default function PainelErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <section
      className="panel"
      role="alert"
      aria-labelledby="painel-erro-titulo"
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
        <span className="eyebrow">Área autenticada</span>
        <h1 id="painel-erro-titulo" style={{ fontSize: "var(--text-2xl)" }}>
          Não foi possível carregar esta página
        </h1>
        <p className="muted" style={{ maxWidth: "60ch" }}>
          Ocorreu uma instabilidade temporária ao preparar os dados deste módulo. Você pode tentar
          novamente agora ou retornar à visão geral do painel.
        </p>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
        <button type="button" className="button" onClick={reset}>
          Tentar novamente
        </button>
        <Link href="/painel" className="button button-secondary">
          Voltar à visão geral
        </Link>
      </div>
    </section>
  );
}
