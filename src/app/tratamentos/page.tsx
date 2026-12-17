import type { Metadata } from "next";
import Link from "next/link";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { SiteIcon, iconForTreatmentSlug } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";
import { TREATMENTS } from "@/content/treatments";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Áreas de acompanhamento",
  description:
    "Conteúdo educativo sobre ansiedade, depressão, TDAH em adultos e transtorno bipolar.",
};

export default function TratamentosHubPage() {
  return (
    <PublicSiteShell>
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <span className="eyebrow eyebrow-pill">
            <span className="eyebrow-dot" aria-hidden="true" />
            Educação em saúde mental
          </span>
          <h1>Áreas de acompanhamento psiquiátrico</h1>
          <p className="lead">
            Guias informativos sobre condições frequentemente avaliadas em consultório, sinais que
            merecem atenção e como funciona o acompanhamento médico estruturado.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="cards-grid cards-grid-2">
            {TREATMENTS.map((topic) => (
              <article key={topic.slug} className="feature-card feature-card-interactive">
                <div className="feature-card-top">
                  <span className="icon-chip icon-chip-lg">
                    <SiteIcon name={iconForTreatmentSlug(topic.slug)} className="site-icon-lg" />
                  </span>
                  <span className="eyebrow">{topic.shortTitle}</span>
                </div>
                <h2 style={{ fontSize: "var(--text-xl)" }}>{topic.title}</h2>
                <p style={{ color: "var(--color-ink-secondary)" }}>{topic.summary}</p>
                <div className="feature-card-footer">
                  <Link href={`/tratamentos/${topic.slug}`} className="button button-secondary">
                    <span>Acessar guia sobre {topic.shortTitle}</span>
                    <SiteIcon name="arrow-right" className="inline-action-arrow" />
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="context-notice" style={{ marginTop: "var(--space-8)" }}>
            <div className="context-notice-header">
              <SiteIcon name="stethoscope" className="site-icon-sm" />
              <strong style={{ color: "var(--brand-deep)" }}>Limites do conteúdo educativo</strong>
            </div>
            <p>
              As informações apresentadas têm finalidade informativa e não configuram diagnóstico,
              prescrição ou promessa de resultado clínico. Toda decisão diagnóstica e terapêutica
              requer consulta médica individualizada.
            </p>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
