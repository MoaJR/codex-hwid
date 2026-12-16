import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";

export const metadata: Metadata = {
  title: "Consulta online por telemedicina",
  description:
    "Saiba como funciona a consulta psiquiátrica online, como preparar seu ambiente e quais são os limites clínicos da modalidade.",
};

export default function ConsultaOnlinePage() {
  return (
    <SiteShell>
      <section className="page-hero">
        <div className="container page-hero-inner">
          <span className="eyebrow">Telepsiquiatria</span>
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
            <h2>Como preparar o seu ambiente</h2>
            <ul style={{ margin: 0, paddingLeft: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-2)", color: "var(--color-ink-secondary)" }}>
              <li>Escolha um local reservado, silencioso e com porta fechada para garantir sigilo.</li>
              <li>Prefira conexão estável à internet, câmera posicionada na altura dos olhos e fones de ouvido.</li>
              <li>Tenha em mãos documentos de identificação, exames recentes e lista de medicações em uso.</li>
            </ul>
          </div>

          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <h2>Limites clínicos da modalidade</h2>
            <ul style={{ margin: 0, paddingLeft: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-2)", color: "var(--color-ink-secondary)" }}>
              <li>Situações de emergência médica ou risco agudo exigem atendimento presencial imediato em serviço de urgência.</li>
              <li>Determinadas avaliações clínicas ou emissões documentais podem demandar encontro presencial conforme critério médico e normas vigentes.</li>
              <li>A indicação da modalidade ideal é sempre reavaliada conforme a necessidade clínica de cada paciente.</li>
            </ul>
          </div>
        </div>

        <div className="container" style={{ marginTop: "var(--space-8)", display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
          <Link href="/agendar" className="button">
            Orientações de agendamento
          </Link>
          <Link href="/contato" className="button button-secondary">
            Canais e orientações de urgência
          </Link>
        </div>
      </section>
    </SiteShell>
  );
}
