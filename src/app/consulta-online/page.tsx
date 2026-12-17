import type { Metadata } from "next";
import Link from "next/link";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { SiteIcon } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Consulta online por telemedicina",
  description:
    "Saiba como funciona a consulta psiquiátrica online, como preparar seu ambiente e quais são os limites clínicos da modalidade.",
};

export default function ConsultaOnlinePage() {
  return (
    <PublicSiteShell>
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <span className="eyebrow eyebrow-pill">
            <span className="eyebrow-dot" aria-hidden="true" />
            Telepsiquiatria
          </span>
          <h1>Consulta online com privacidade e estrutura clínica</h1>
          <p className="lead">
            A teleconsulta permite realizar avaliações e seguimentos psiquiátricos com a mesma
            atenção diagnóstica do atendimento presencial, respeitando critérios éticos e técnicos.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container cards-grid cards-grid-2">
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-lg">
                <SiteIcon name="home-quiet" className="site-icon-lg" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>Como preparar o seu ambiente</h2>
            </div>
            <ul className="check-list">
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="check-circle" />
                </span>
                <span>Escolha um local reservado, silencioso e com porta fechada para garantir sigilo.</span>
              </li>
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="check-circle" />
                </span>
                <span>Prefira conexão estável à internet, câmera posicionada na altura dos olhos e fones de ouvido.</span>
              </li>
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="check-circle" />
                </span>
                <span>Tenha em mãos documentos de identificação, exames recentes e lista de medicações em uso.</span>
              </li>
            </ul>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-lg icon-chip-serene">
                <SiteIcon name="stethoscope" className="site-icon-lg" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>Limites clínicos da modalidade</h2>
            </div>
            <ul className="check-list">
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="info" />
                </span>
                <span>Situações de emergência médica ou risco agudo exigem atendimento presencial imediato em serviço de urgência.</span>
              </li>
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="info" />
                </span>
                <span>Determinadas avaliações clínicas ou emissões documentais podem demandar encontro presencial conforme critério médico e normas vigentes.</span>
              </li>
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="info" />
                </span>
                <span>A indicação da modalidade ideal é sempre reavaliada conforme a necessidade clínica de cada paciente.</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="container" style={{ marginTop: "var(--space-8)", display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <Link href="/agendar" className="button">
            <SiteIcon name="calendar" className="site-icon-sm" />
            <span>Orientações de agendamento</span>
          </Link>
          <Link href="/contato" className="button button-secondary">
            <SiteIcon name="phone-alert" className="site-icon-sm" />
            <span>Canais e orientações de urgência</span>
          </Link>
        </div>
      </section>
    </PublicSiteShell>
  );
}
