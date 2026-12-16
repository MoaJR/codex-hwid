import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { TREATMENTS } from "@/content/treatments";

export const metadata: Metadata = {
  title: "Áreas de acompanhamento",
  description:
    "Conteúdo educativo sobre ansiedade, depressão, TDAH em adultos e transtorno bipolar.",
};

export default function TratamentosHubPage() {
  return (
    <SiteShell>
      <section className="page-hero">
        <div className="container page-hero-inner">
          <span className="eyebrow">Educação em saúde mental</span>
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
              <article key={topic.slug} className="feature-card">
                <h2>{topic.title}</h2>
                <p style={{ color: "var(--color-ink-secondary)" }}>{topic.summary}</p>
                <div className="feature-card-footer">
                  <Link href={`/tratamentos/${topic.slug}`} className="button button-secondary">
                    Acessar guia sobre {topic.shortTitle}
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div className="context-notice" style={{ marginTop: "var(--space-8)" }}>
            <strong style={{ color: "var(--brand-deep)" }}>Limites do conteúdo educativo</strong>
            <p>
              As informações apresentadas têm finalidade informativa e não configuram diagnóstico,
              prescrição ou promessa de resultado clínico. Toda decisão diagnóstica e terapêutica
              requer consulta médica individualizada.
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
