import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { DOCTOR_CONFIG } from "@/config/doctor";

export const metadata: Metadata = {
  title: "Sobre o médico",
  description:
    "Conheça a abordagem clínica do Dr. Douglas Vaz em psiquiatria, pautada em acolhimento, escuta qualificada e medicina baseada em evidências.",
};

export default function SobrePage() {
  return (
    <SiteShell>
      <section className="page-hero">
        <div className="container page-hero-inner">
          <span className="eyebrow">Apresentação profissional</span>
          <h1>{DOCTOR_CONFIG.name}</h1>
          <p className="lead">
            Uma prática clínica dedicada à escuta cuidadosa, à precisão diagnóstica e à promoção
            sustentável de saúde mental e qualidade de vida.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container hero-grid">
          <div className="prose-stack">
            <h2>Direção de cuidado</h2>
            <p>
              O acompanhamento psiquiátrico exige tempo, clareza e respeito à trajetória individual
              de cada pessoa. A consulta não se resume a listar sintomas isolados: busca compreender
              contexto de vida, fatores biológicos, rotina, vínculos e objetivos reais de quem
              procura ajuda.
            </p>
            <p>
              Cada plano terapêutico é construído com base em evidências científicas atualizadas e
              comunicação transparente — explicando indicações, alternativas, tempo esperado de
              resposta e acompanhamento seguro ao longo do tratamento.
            </p>

            <div className="context-notice" role="note" aria-label="Nota sobre dados institucionais">
              <strong style={{ color: "var(--brand-deep)" }}>
                Transparência sobre registros profissionais
              </strong>
              <p>{DOCTOR_CONFIG.credentialsNote}</p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", paddingTop: "var(--space-2)" }}>
              <Link href="/tratamentos" className="button">
                Ver áreas de acompanhamento
              </Link>
              <Link href="/consulta-online" className="button button-secondary">
                Como funciona a teleconsulta
              </Link>
            </div>
          </div>

          <aside className="portrait-card" aria-label="Fotografia institucional">
            <Image
              src={DOCTOR_CONFIG.brandAssets.portrait.src}
              alt={DOCTOR_CONFIG.brandAssets.portrait.alt}
              width={DOCTOR_CONFIG.brandAssets.portrait.width}
              height={DOCTOR_CONFIG.brandAssets.portrait.height}
              className="portrait-image"
              sizes="(max-width: 900px) 320px, 340px"
            />
            <div className="portrait-caption">
              <strong>{DOCTOR_CONFIG.name}</strong>
              <span>{DOCTOR_CONFIG.specialtyLabel}</span>
            </div>
          </aside>
        </div>
      </section>
    </SiteShell>
  );
}
