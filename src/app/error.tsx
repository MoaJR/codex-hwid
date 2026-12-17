"use client";

import React from "react";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { SiteIcon } from "@/components/site/site-icons";

/**
 * Contorno de erro das páginas públicas. Substitui apenas o conteúdo da rota
 * dentro da casca institucional e nunca exibe mensagem técnica, stack ou
 * detalhes internos do servidor. O painel autenticado mantém seu próprio
 * contorno seguro em `src/app/painel/error.tsx`.
 */
export default function RootErrorBoundary({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <SiteShell>
      <section className="section">
        <div className="container">
          <div
            className="panel"
            role="alert"
            aria-labelledby="erro-global-titulo"
            style={{
              maxWidth: "640px",
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-4)",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-lg">
                <SiteIcon name="info" className="site-icon-lg" />
              </span>
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Instabilidade temporária
              </span>
            </div>

            <h1 id="erro-global-titulo" style={{ fontSize: "var(--text-2xl)" }}>
              Não foi possível carregar esta página
            </h1>
            <p style={{ color: "var(--color-ink-secondary)", maxWidth: "56ch" }}>
              Ocorreu uma instabilidade temporária ao preparar o conteúdo. Você pode tentar
              novamente agora ou voltar ao início do site para continuar navegando.
            </p>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <button type="button" className="button" onClick={reset}>
                Tentar novamente
              </button>
              <Link href="/" className="button button-secondary">
                <SiteIcon name="arrow-left" className="site-icon-sm" />
                <span>Voltar ao início</span>
              </Link>
            </div>

            <p className="muted">
              Se precisar de atendimento, consulte os canais oficiais confirmados em{" "}
              <Link href="/agendar">orientações de agendamento</Link>. Nenhum dado clínico é
              exibido nesta tela.
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
