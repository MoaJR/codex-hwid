import Image from "next/image";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { TREATMENTS } from "@/content/treatments";
import { SEED_ARTICLES } from "@/content/articles";
import { filterPublicArticles } from "@/modules/content/publication.mjs";

export default function HomePage() {
  const featuredArticles = filterPublicArticles(SEED_ARTICLES).slice(0, 3);

  return (
    <SiteShell>
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow">Psiquiatria clínica • Escuta e ciência</span>
            <h1>Cuidado psiquiátrico com acolhimento, clareza diagnóstica e rigor científico</h1>
            <p className="lead">
              Acompanhamento individualizado com o {DOCTOR_CONFIG.name}, voltado à compreensão
              integral da sua história clínica, estabilidade emocional e qualidade de vida.
            </p>

            <div className="hero-actions">
              <Link href="/agendar" className="button">
                Como funciona o agendamento
              </Link>
              <Link href="/tratamentos" className="button button-secondary">
                Conhecer áreas de acompanhamento
              </Link>
            </div>

            <div className="hero-pillars" aria-label="Pilares do atendimento">
              <div className="hero-pillar-item">
                <strong>Avaliação criteriosa</strong>
                <span>Tempo adequado para escuta, histórico longitudinal e diagnóstico diferencial.</span>
              </div>
              <div className="hero-pillar-item">
                <strong>Decisão compartilhada</strong>
                <span>Plano terapêutico explicado com transparência e metas realistas.</span>
              </div>
              <div className="hero-pillar-item">
                <strong>Continuidade segura</strong>
                <span>Acompanhamento estruturado presencial ou por telemedicina conforme indicação.</span>
              </div>
            </div>
          </div>

          <aside className="portrait-card" aria-label="Apresentação do médico">
            <Image
              src={DOCTOR_CONFIG.brandAssets.portrait.src}
              alt={DOCTOR_CONFIG.brandAssets.portrait.alt}
              width={DOCTOR_CONFIG.brandAssets.portrait.width}
              height={DOCTOR_CONFIG.brandAssets.portrait.height}
              className="portrait-image"
              sizes="(max-width: 900px) 320px, 340px"
              priority
            />
            <div className="portrait-caption">
              <strong>{DOCTOR_CONFIG.name}</strong>
              <span>Médico — {DOCTOR_CONFIG.specialtyLabel}</span>
            </div>
          </aside>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="eyebrow">Áreas de acompanhamento</span>
            <h2>Conteúdo educativo para apoiar decisões conscientes</h2>
            <p className="lead">
              Conheça os principais motivos de busca por avaliação psiquiátrica e entenda quando o
              acompanhamento médico pode ajudar.
            </p>
          </div>

          <div className="cards-grid cards-grid-2">
            {TREATMENTS.map((topic) => (
              <article key={topic.slug} className="feature-card">
                <h3>{topic.title}</h3>
                <p style={{ color: "var(--color-ink-secondary)" }}>{topic.summary}</p>
                <div className="feature-card-footer">
                  <Link href={`/tratamentos/${topic.slug}`} className="inline-action-link">
                    Ler orientação completa sobre {topic.shortTitle} →
                  </Link>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="section section-surface">
        <div className="container">
          <div className="section-header">
            <span className="eyebrow">Como conduzimos o cuidado</span>
            <h2>Etapas claras desde o primeiro encontro</h2>
          </div>

          <div className="cards-grid cards-grid-3">
            <div className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <span className="eyebrow">1. Primeira avaliação</span>
              <h3>Escuta aprofundada</h3>
              <p style={{ color: "var(--color-ink-secondary)" }}>
                Levantamento cuidadoso dos sintomas atuais, trajetória de vida, rotina de sono,
                histórico médico e tratamentos prévios.
              </p>
            </div>
            <div className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <span className="eyebrow">2. Plano terapêutico</span>
              <h3>Clareza e alinhamento</h3>
              <p style={{ color: "var(--color-ink-secondary)" }}>
                Explicação objetiva das hipóteses clínicas e construção conjunta das condutas,
                orientações práticas e prazos esperados.
              </p>
            </div>
            <div className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <span className="eyebrow">3. Seguimento</span>
              <h3>Acompanhamento longitudinal</h3>
              <p style={{ color: "var(--color-ink-secondary)" }}>
                Monitoramento de evolução, segurança e autonomia, com diálogo integrado junto a
                psicólogos e demais profissionais de saúde quando pertinente.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="eyebrow">Leituras educativas</span>
            <h2>Artigos sobre saúde mental e qualidade de vida</h2>
          </div>

          <div className="cards-grid cards-grid-3">
            {featuredArticles.map((article) => (
              <article key={article.slug} className="feature-card">
                <span className="eyebrow">{article.category}</span>
                <h3>{article.title}</h3>
                <p style={{ color: "var(--color-ink-secondary)" }}>{article.summary}</p>
                <div className="feature-card-footer">
                  <span className="muted" style={{ display: "block", marginBottom: "var(--space-2)" }}>
                    Leitura de {article.readingMinutes} min
                  </span>
                  <Link href={`/blog/${article.slug}`} className="inline-action-link">
                    Ler artigo educativo →
                  </Link>
                </div>
              </article>
            ))}
          </div>

          <div style={{ marginTop: "var(--space-6)" }}>
            <Link href="/blog" className="button button-secondary">
              Ver todos os conteúdos publicados
            </Link>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-banner">
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <h2>Atendimento presencial e por telemedicina</h2>
              <p>
                Pacientes já cadastrados contam com portal autenticado próprio. Para novas
                solicitações ou dúvidas iniciais, consulte as orientações de agendamento e contato.
              </p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
              <Link href="/agendar" className="button button-light">
                Ver orientações de agendamento
              </Link>
              <Link href="/consulta-online" className="button">
                Entender a consulta online
              </Link>
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
