import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PublicSiteShell } from "@/components/site/public-site-shell";
import { SiteIcon, iconForTreatmentSlug } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";
import { TREATMENTS, findTreatmentBySlug } from "@/content/treatments";

export function generateStaticParams() {
  return TREATMENTS.map((topic) => ({ slug: topic.slug }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const topic = findTreatmentBySlug(slug);
  if (!topic) {
    return { title: "Página não encontrada" };
  }
  return {
    title: topic.title,
    description: topic.summary,
  };
}

export default async function TratamentoDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const topic = findTreatmentBySlug(slug);

  if (!topic) {
    notFound();
  }

  return (
    <PublicSiteShell>
      <section className="page-hero">
        <SubtleHorizonVector />
        <div className="container page-hero-inner">
          <Link href="/tratamentos" className="inline-action-link">
            <SiteIcon name="arrow-left" className="site-icon-sm" />
            <span>Voltar para áreas de acompanhamento</span>
          </Link>
          <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
            <span className="icon-chip icon-chip-lg">
              <SiteIcon name={iconForTreatmentSlug(topic.slug)} className="site-icon-lg" />
            </span>
            <span className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              Guia educativo • {topic.shortTitle}
            </span>
          </div>
          <h1>{topic.title}</h1>
          <p className="lead">{topic.summary}</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="prose-stack">
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                <span className="icon-chip">
                  <SiteIcon name="stethoscope" />
                </span>
                <h2 style={{ fontSize: "var(--text-xl)" }}>Quando considerar uma avaliação médica</h2>
              </div>
              <ul className="check-list">
                {topic.whenToSeekHelp.map((item) => (
                  <li key={item} className="check-list-item">
                    <span className="check-list-icon">
                      <SiteIcon name="check-circle" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                <span className="icon-chip icon-chip-serene">
                  <SiteIcon name="continuity" />
                </span>
                <h2 style={{ fontSize: "var(--text-xl)" }}>Como o acompanhamento é estruturado</h2>
              </div>
              <ul className="check-list">
                {topic.howCareWorks.map((item) => (
                  <li key={item} className="check-list-item">
                    <span className="check-list-icon">
                      <SiteIcon name="check-circle" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="context-notice">
              <div className="context-notice-header">
                <SiteIcon name="info" className="site-icon-sm" />
                <strong style={{ color: "var(--brand-deep)" }}>Orientação importante</strong>
              </div>
              <p>{topic.importantBoundaries}</p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <Link href="/agendar" className="button">
                <SiteIcon name="calendar" className="site-icon-sm" />
                <span>Ver orientações de agendamento</span>
              </Link>
              <Link href="/blog" className="button button-secondary">
                <SiteIcon name="book" className="site-icon-sm" />
                <span>Ler artigos relacionados</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </PublicSiteShell>
  );
}
