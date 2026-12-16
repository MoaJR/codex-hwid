import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";

export const metadata: Metadata = {
  title: "Agendamento",
  description:
    "Orientações para pacientes cadastrados acessarem sua área autenticada ou para primeiro contato institucional.",
};

export default function AgendarPage() {
  return (
    <SiteShell>
      <section className="page-hero">
        <div className="container page-hero-inner">
          <span className="eyebrow">Acesso ao atendimento</span>
          <h1>Como iniciar ou acompanhar seu agendamento</h1>
          <p className="lead">
            Para proteger seus dados pessoais, este site público não realiza coleta anônima de
            informações nem reserva pública automática.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container cards-grid cards-grid-2">
          <article className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <span className="eyebrow">Pacientes já cadastrados</span>
            <h2>Acessar o Portal do paciente</h2>
            <p style={{ color: "var(--color-ink-secondary)" }}>
              Se você já possui conta ativa provisionada pelo consultório, acesse sua área
              autenticada para gerenciar sua conta e acompanhar seus recursos habilitados.
            </p>
            <div style={{ marginTop: "auto", paddingTop: "var(--space-2)" }}>
              <Link href="/login" className="button">
                Entrar na área autenticada
              </Link>
            </div>
          </article>

          <article className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <span className="eyebrow">Primeira consulta</span>
            <h2>Orientações para primeiro contato</h2>
            <p style={{ color: "var(--color-ink-secondary)" }}>
              Novos pacientes realizam o primeiro contato pelos canais institucionais da recepção
              para orientações iniciais e cadastro assistido pela equipe.
            </p>
            <div style={{ marginTop: "auto", paddingTop: "var(--space-2)" }}>
              <Link href="/contato" className="button button-secondary">
                Consultar canais de contato
              </Link>
            </div>
          </article>
        </div>

        <div className="container" style={{ marginTop: "var(--space-8)" }}>
          <div className="context-notice">
            <strong style={{ color: "var(--brand-deep)" }}>Proteção de dados desde a origem</strong>
            <p>
              Nenhum dado pessoal ou relato clínico é solicitado em páginas públicas. Leia nossa{" "}
              <Link href="/privacidade">página de privacidade</Link> para conhecer os controles de
              segurança aplicados.
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
