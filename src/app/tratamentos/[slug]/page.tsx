import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/site/site-shell";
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
    <SiteShell>
      <section className="page-hero">
        <div className="container page-hero-inner">
          <Link href="/tratamentos" className="inline-action-link">
            ← Voltar para áreas de acompanhamento
          </Link>
          <span className="eyebrow">Guia educativo</span>
          <h1>{topic.title}</h1>
          <p className="lead">{topic.summary}</p>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="prose-stack">
            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <h2>Quando considerar uma avaliação médica</h2>
              <ul>
                {topic.whenToSeekHelp.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
              <h2>Como o acompanhamento é estruturado</h2>
              <ul>
                {topic.howCareWorks.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="context-notice">
              <strong style={{ color: "var(--brand-deep)" }}>Orientação importante</strong>
              <p>{topic.importantBoundaries}</p>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <Link href="/agendar" className="button">
                Ver orientações de agendamento
              </Link>
              <Link href="/blog" className="button button-secondary">
                Ler artigos relacionados
              </Link>
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
