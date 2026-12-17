import type { Metadata } from "next";
import Link from "next/link";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { SiteIcon } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Agendamento",
  description:
    "Orientações para pacientes cadastrados acessarem sua área autenticada ou para primeiro contato institucional.",
};

export default function AgendarPage() {
  return (
    <PublicSiteShell>
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <span className="eyebrow eyebrow-pill">
            <span className="eyebrow-dot" aria-hidden="true" />
            Acesso ao atendimento
          </span>
          <h1>Como iniciar ou acompanhar seu agendamento</h1>
          <p className="lead">
            Para proteger seus dados pessoais, este site público não realiza coleta anônima de
            informações nem reserva pública automática.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container cards-grid cards-grid-2">
          <article className="feature-card feature-card-interactive">
            <div className="feature-card-top">
              <span className="icon-chip icon-chip-lg">
                <SiteIcon name="portal" className="site-icon-lg" />
              </span>
              <span className="eyebrow">Pacientes já cadastrados</span>
            </div>
            <h2 style={{ fontSize: "var(--text-xl)" }}>Acessar o Portal do paciente</h2>
            <p style={{ color: "var(--color-ink-secondary)" }}>
              Se você já possui conta ativa provisionada pelo consultório, acesse sua área
              autenticada para gerenciar sua conta e acompanhar seus recursos habilitados.
            </p>
            <div className="feature-card-footer">
              <Link href="/login" className="button">
                <SiteIcon name="portal" className="site-icon-sm" />
                <span>Entrar na área autenticada</span>
              </Link>
            </div>
          </article>

          <article className="feature-card feature-card-interactive">
            <div className="feature-card-top">
              <span className="icon-chip icon-chip-lg icon-chip-serene">
                <SiteIcon name="user-plus" className="site-icon-lg" />
              </span>
              <span className="eyebrow">Primeira consulta</span>
            </div>
            <h2 style={{ fontSize: "var(--text-xl)" }}>Orientações para primeiro contato</h2>
            <p style={{ color: "var(--color-ink-secondary)" }}>
              Novos pacientes realizam o primeiro contato pelos canais institucionais da recepção
              para orientações iniciais e cadastro assistido pela equipe.
            </p>
            <div className="feature-card-footer">
              <Link href="/contato" className="button button-secondary">
                <span>Consultar canais de contato</span>
                <SiteIcon name="arrow-right" className="inline-action-arrow" />
              </Link>
            </div>
          </article>
        </div>

        <div className="container" style={{ marginTop: "var(--space-8)" }}>
          <div className="context-notice">
            <div className="context-notice-header">
              <SiteIcon name="shield-check" className="site-icon-sm" />
              <strong style={{ color: "var(--brand-deep)" }}>Proteção de dados desde a origem</strong>
            </div>
            <p>
              Nenhum dado pessoal ou relato clínico é solicitado em páginas públicas. Leia nossa{" "}
              <Link href="/privacidade">página de privacidade</Link> para conhecer os controles de
              segurança aplicados.
            </p>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
