import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { SiteIcon } from "@/components/site/site-icons";
import {
  PortraitAuraVector,
  SubtleHorizonVector,
} from "@/components/site/site-illustrations";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { getPublicInstitutionalSettings } from "@/modules/settings/settings-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Sobre o médico",
  description:
    "Conheça a abordagem clínica do Dr. Douglas Vaz em saúde mental, pautada em acolhimento, escuta qualificada e medicina baseada em evidências.",
};

export default async function SobrePage() {
  const institutional = await getPublicInstitutionalSettings();

  return (
    <SiteShell
      specialtyLabel={institutional.titleLabel}
      footerBio={institutional.footerBio}
    >
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <span className="eyebrow eyebrow-pill">
            <span className="eyebrow-dot" aria-hidden="true" />
            Apresentação profissional
          </span>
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

            <ul className="check-list" aria-label="Princípios da prática clínica">
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="listening" />
                </span>
                <span>Escuta qualificada e anamnese longitudinal sem pressa.</span>
              </li>
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="compass" />
                </span>
                <span>Explicação acessível das hipóteses diagnósticas e opções terapêuticas.</span>
              </li>
              <li className="check-list-item">
                <span className="check-list-icon">
                  <SiteIcon name="shield-check" />
                </span>
                <span>Sigilo ético rigoroso e proteção de dados desde o primeiro contato.</span>
              </li>
            </ul>

            {institutional.biographyParagraphs.length > 0 && (
              <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <h2 style={{ fontSize: "var(--text-xl)" }}>Formação e trajetória</h2>
                {institutional.biographyParagraphs.map((paragraph, idx) => (
                  <p key={idx}>{paragraph}</p>
                ))}
              </div>
            )}

            {institutional.credentialsLine ? (
              <div className="context-notice" role="note" aria-label="Registros profissionais">
                <div className="context-notice-header">
                  <SiteIcon name="shield-check" className="site-icon-sm" />
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Identificação profissional
                  </strong>
                </div>
                <p>
                  <strong>{DOCTOR_CONFIG.name}</strong> — {institutional.titleLabel} (
                  <strong>{institutional.credentialsLine}</strong>).
                </p>
              </div>
            ) : (
              !institutional.hasConfirmedCredentials && (
                <div className="context-notice" role="note" aria-label="Nota sobre dados institucionais">
                  <div className="context-notice-header">
                    <SiteIcon name="info" className="site-icon-sm" />
                    <strong style={{ color: "var(--brand-deep)" }}>
                      Transparência sobre registros profissionais
                    </strong>
                  </div>
                  <p>{DOCTOR_CONFIG.credentialsNote}</p>
                </div>
              )
            )}

            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)", paddingTop: "var(--space-2)" }}>
              <Link href="/tratamentos" className="button">
                <span>Ver áreas de acompanhamento</span>
                <SiteIcon name="arrow-right" className="inline-action-arrow" />
              </Link>
              <Link href="/consulta-online" className="button button-secondary">
                <SiteIcon name="video" className="site-icon-sm" />
                <span>Como funciona a teleconsulta</span>
              </Link>
            </div>
          </div>

          <aside className="portrait-card" aria-label="Fotografia institucional">
            <div className="portrait-stage">
              <PortraitAuraVector />
              <span className="portrait-badge">
                <SiteIcon name="stethoscope" className="site-icon-sm" />
                <span>Cuidado individualizado</span>
              </span>
              <Image
                src={DOCTOR_CONFIG.brandAssets.portrait.src}
                alt={DOCTOR_CONFIG.brandAssets.portrait.alt}
                width={DOCTOR_CONFIG.brandAssets.portrait.width}
                height={DOCTOR_CONFIG.brandAssets.portrait.height}
                className="portrait-image"
                sizes="(max-width: 900px) 320px, 340px"
              />
            </div>
            <div className="portrait-caption">
              <div className="portrait-caption-text">
                <strong>{DOCTOR_CONFIG.name}</strong>
                <span>{institutional.titleLabel}</span>
                {institutional.credentialsLine && (
                  <span>{institutional.credentialsLine}</span>
                )}
              </div>
              <span className="portrait-caption-mark" aria-hidden="true">
                <Image
                  src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                  alt=""
                  aria-hidden="true"
                  width={26}
                  height={32}
                  style={{ width: "22px", height: "auto" }}
                />
              </span>
            </div>
          </aside>
        </div>
      </section>
    </SiteShell>
  );
}
