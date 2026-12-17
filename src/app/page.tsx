import Image from "next/image";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { SiteIcon, iconForTreatmentSlug } from "@/components/site/site-icons";
import {
  CareConnectionVector,
  PortraitAuraVector,
} from "@/components/site/site-illustrations";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { TREATMENTS } from "@/content/treatments";
import { listPublicArticles } from "@/modules/content/repository";
import { getPublicInstitutionalSettings } from "@/modules/settings/settings-store";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  // Fonte única de conteúdo público: a mesma do blog, do sitemap e de /api/articles.
  const [featuredArticles, institutional] = await Promise.all([
    listPublicArticles().then((articles) => articles.slice(0, 3)),
    getPublicInstitutionalSettings(),
  ]);

  return (
    <SiteShell
      specialtyLabel={institutional.titleLabel}
      footerBio={institutional.footerBio}
    >
      <section className="hero-section">
        <div className="container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              {institutional.heroEyebrow}
            </span>
            <h1>{institutional.heroHeading}</h1>
            <p className="lead">
              Acompanhamento individualizado com o {DOCTOR_CONFIG.name}, voltado à compreensão
              integral da sua história clínica, estabilidade emocional e qualidade de vida.
            </p>

            <div className="hero-actions">
              <Link href="/agendar" className="button">
                <SiteIcon name="calendar" className="site-icon-sm" />
                <span>Como funciona o agendamento</span>
                <SiteIcon name="arrow-right" className="inline-action-arrow" />
              </Link>
              <Link href="/tratamentos" className="button button-secondary">
                <span>Conhecer áreas de acompanhamento</span>
              </Link>
            </div>

            <div className="hero-pillars" aria-label="Pilares do atendimento">
              <div className="hero-pillar-item">
                <div className="hero-pillar-head">
                  <span className="icon-chip">
                    <SiteIcon name="listening" />
                  </span>
                  <strong>Avaliação criteriosa</strong>
                </div>
                <span>Tempo adequado para escuta, histórico longitudinal e diagnóstico diferencial.</span>
              </div>
              <div className="hero-pillar-item">
                <div className="hero-pillar-head">
                  <span className="icon-chip">
                    <SiteIcon name="compass" />
                  </span>
                  <strong>Decisão compartilhada</strong>
                </div>
                <span>Plano terapêutico explicado com transparência e metas realistas.</span>
              </div>
              <div className="hero-pillar-item">
                <div className="hero-pillar-head">
                  <span className="icon-chip">
                    <SiteIcon name="continuity" />
                  </span>
                  <strong>Continuidade segura</strong>
                </div>
                <span>Acompanhamento estruturado presencial ou por telemedicina conforme indicação.</span>
              </div>
            </div>
          </div>

          <aside className="portrait-card" aria-label="Apresentação do médico">
            <div className="portrait-stage">
              <PortraitAuraVector />
              <span className="portrait-badge">
                <SiteIcon name="stethoscope" className="site-icon-sm" />
                <span>{institutional.portraitBadge}</span>
              </span>
              <Image
                src={DOCTOR_CONFIG.brandAssets.portrait.src}
                alt={DOCTOR_CONFIG.brandAssets.portrait.alt}
                width={DOCTOR_CONFIG.brandAssets.portrait.width}
                height={DOCTOR_CONFIG.brandAssets.portrait.height}
                className="portrait-image"
                sizes="(max-width: 900px) 320px, 340px"
                priority
              />
            </div>
            <div className="portrait-caption">
              <div className="portrait-caption-text">
                <strong>{DOCTOR_CONFIG.name}</strong>
                <span>{institutional.portraitSubtitle}</span>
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

      <section className="section">
        <div className="container">
          <div className="section-header">
            <span className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              Áreas de acompanhamento
            </span>
            <h2>Conteúdo educativo para apoiar decisões conscientes</h2>
            <p className="lead">
              Conheça os principais motivos de busca por avaliação psiquiátrica e entenda quando o
              acompanhamento médico pode ajudar.
            </p>
          </div>

          <div className="cards-grid cards-grid-2">
            {TREATMENTS.map((topic) => (
              <article key={topic.slug} className="feature-card feature-card-interactive">
                <div className="feature-card-top">
                  <span className="icon-chip icon-chip-lg">
                    <SiteIcon name={iconForTreatmentSlug(topic.slug)} className="site-icon-lg" />
                  </span>
                  <span className="eyebrow">{topic.shortTitle}</span>
                </div>
                <h3>{topic.title}</h3>
                <p style={{ color: "var(--color-ink-secondary)" }}>{topic.summary}</p>
                <div className="feature-card-footer">
                  <Link href={`/tratamentos/${topic.slug}`} className="inline-action-link">
                    <span>Ler orientação completa sobre {topic.shortTitle}</span>
                    <SiteIcon name="arrow-right" className="inline-action-arrow" />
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
            <span className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              Como conduzimos o cuidado
            </span>
            <h2>Etapas claras desde o primeiro encontro</h2>
            <p className="lead">
              Um percurso clínico previsível, sem pressa e orientado pela escuta atenta em cada
              fase do acompanhamento.
            </p>
          </div>

          <div className="cards-grid cards-grid-3">
            <div className="journey-card">
              <div className="journey-card-top">
                <span className="journey-step-pill">01 • Primeira avaliação</span>
                <span className="icon-chip">
                  <SiteIcon name="listening" />
                </span>
              </div>
              <h3>Escuta aprofundada</h3>
              <p style={{ color: "var(--color-ink-secondary)" }}>
                Levantamento cuidadoso dos sintomas atuais, trajetória de vida, rotina de sono,
                histórico médico e tratamentos prévios.
              </p>
            </div>

            <div className="journey-card">
              <div className="journey-card-top">
                <span className="journey-step-pill">02 • Plano terapêutico</span>
                <span className="icon-chip">
                  <SiteIcon name="compass" />
                </span>
              </div>
              <h3>Clareza e alinhamento</h3>
              <p style={{ color: "var(--color-ink-secondary)" }}>
                Explicação objetiva das hipóteses clínicas e construção conjunta das condutas,
                orientações práticas e prazos esperados.
              </p>
            </div>

            <div className="journey-card">
              <div className="journey-card-top">
                <span className="journey-step-pill">03 • Seguimento</span>
                <span className="icon-chip">
                  <SiteIcon name="continuity" />
                </span>
              </div>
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
            <span className="eyebrow eyebrow-pill">
              <span className="eyebrow-dot" aria-hidden="true" />
              Leituras educativas
            </span>
            <h2>Artigos sobre saúde mental e qualidade de vida</h2>
          </div>

          {featuredArticles.length === 0 ? (
            <div className="panel" role="status">
              <h3 style={{ fontSize: "var(--text-lg)" }}>Nenhum conteúdo publicado no momento</h3>
              <p style={{ color: "var(--color-ink-secondary)", marginTop: "var(--space-2)" }}>
                Os artigos educativos aparecem aqui assim que forem publicados pelo consultório.
              </p>
            </div>
          ) : (
            <div className="cards-grid cards-grid-3">
              {featuredArticles.map((article) => (
                <article key={article.slug} className="feature-card feature-card-interactive">
                  <div className="feature-card-top">
                    <span className="eyebrow">{article.category}</span>
                    <span className="icon-chip icon-chip-serene">
                      <SiteIcon name="book" />
                    </span>
                  </div>
                  <h3>{article.title}</h3>
                  <p style={{ color: "var(--color-ink-secondary)" }}>{article.summary}</p>
                  <div className="feature-card-footer">
                    <span className="feature-card-meta" style={{ marginBottom: "var(--space-2)" }}>
                      <SiteIcon name="clock" className="site-icon-sm" />
                      <span>Leitura de {article.readingMinutes} min</span>
                    </span>
                    <div>
                      <Link href={`/blog/${article.slug}`} className="inline-action-link">
                        <span>Ler artigo educativo</span>
                        <SiteIcon name="arrow-right" className="inline-action-arrow" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}

          <div style={{ marginTop: "var(--space-6)" }}>
            <Link href="/blog" className="button button-secondary">
              <SiteIcon name="book" className="site-icon-sm" />
              <span>Ver todos os conteúdos publicados</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="cta-banner">
            <CareConnectionVector />
            <div className="cta-banner-content">
              <span className="icon-chip icon-chip-on-dark">
                <SiteIcon name="video" />
              </span>
              <h2>Atendimento presencial e por telemedicina</h2>
              <p>
                Pacientes já cadastrados contam com portal autenticado próprio. Para novas
                solicitações ou dúvidas iniciais, consulte as orientações de agendamento e contato.
              </p>
            </div>
            <div className="cta-banner-actions">
              <Link href="/agendar" className="button button-light">
                <SiteIcon name="calendar" className="site-icon-sm" />
                <span>Ver orientações de agendamento</span>
              </Link>
              <Link href="/consulta-online" className="button button-on-dark">
                <span>Entender a consulta online</span>
                <SiteIcon name="arrow-right" className="inline-action-arrow" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
