import Image from "next/image";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { SiteIcon, iconForTreatmentSlug } from "@/components/site/site-icons";
import {
  CareConnectionVector,
  HomeAboutRingsVector,
  HomeHeroContourVector,
  PortraitAuraVector,
} from "@/components/site/site-illustrations";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { TREATMENTS } from "@/content/treatments";
import { listPublicArticles } from "@/modules/content/repository";
import { getPublicInstitutionalSettings } from "@/modules/settings/settings-store";

export const dynamic = "force-dynamic";

const CARE_PILLARS = [
  {
    index: "01",
    icon: "listening" as const,
    title: "Avaliação criteriosa",
    description:
      "Tempo adequado para escuta, histórico longitudinal e diagnóstico diferencial.",
  },
  {
    index: "02",
    icon: "compass" as const,
    title: "Decisão compartilhada",
    description: "Plano terapêutico explicado com transparência e metas realistas.",
  },
  {
    index: "03",
    icon: "continuity" as const,
    title: "Continuidade segura",
    description:
      "Acompanhamento estruturado presencial ou por telemedicina conforme indicação.",
  },
] as const;

const CARE_STEPS = [
  {
    step: "01",
    stage: "Primeira avaliação",
    icon: "listening" as const,
    title: "Escuta aprofundada",
    description:
      "Levantamento cuidadoso dos sintomas atuais, trajetória de vida, rotina de sono, histórico médico e tratamentos prévios.",
  },
  {
    step: "02",
    stage: "Plano terapêutico",
    icon: "compass" as const,
    title: "Clareza e alinhamento",
    description:
      "Explicação objetiva das hipóteses clínicas e construção conjunta das condutas, orientações práticas e prazos esperados.",
  },
  {
    step: "03",
    stage: "Seguimento",
    icon: "continuity" as const,
    title: "Acompanhamento longitudinal",
    description:
      "Monitoramento de evolução, segurança e autonomia, com diálogo integrado junto a psicólogos e demais profissionais de saúde quando pertinente.",
  },
] as const;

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
      <section className="home-hero">
        <HomeHeroContourVector />
        <div className="container home-hero-grid">
          <div className="home-hero-copy">
            <span className="eyebrow eyebrow-pill home-reveal home-reveal-1">
              <span className="eyebrow-dot" aria-hidden="true" />
              {institutional.heroEyebrow}
            </span>
            <h1 className="home-hero-title home-reveal home-reveal-2">
              {institutional.heroHeading}
            </h1>
            <p className="lead home-hero-lead home-reveal home-reveal-3">
              Acompanhamento individualizado com o {DOCTOR_CONFIG.name}, voltado à compreensão
              integral da sua história clínica, estabilidade emocional e qualidade de vida.
            </p>

            <div className="hero-actions home-hero-actions home-reveal home-reveal-4">
              <Link href="/agendar" className="button home-hero-cta">
                <SiteIcon name="calendar" className="site-icon-sm" />
                <span>Como funciona o agendamento</span>
                <SiteIcon name="arrow-right" className="inline-action-arrow" />
              </Link>
              <Link href="/tratamentos" className="button button-secondary">
                <span>Conhecer áreas de acompanhamento</span>
              </Link>
            </div>

            <ul
              className="home-hero-meta home-reveal home-reveal-5"
              aria-label="Características do atendimento"
            >
              <li className="home-hero-meta-item">
                <SiteIcon name="video" className="site-icon-sm" />
                <span>{institutional.portraitBadge}</span>
              </li>
              <li className="home-hero-meta-item">
                <SiteIcon name="shield-check" className="site-icon-sm" />
                <span>Sigilo ético e dados protegidos</span>
              </li>
            </ul>
          </div>

          <aside className="home-portrait" aria-label="Apresentação do médico">
            <div className="home-portrait-frame">
              <span className="home-portrait-glow" aria-hidden="true" />
              <PortraitAuraVector />
              <Image
                src={DOCTOR_CONFIG.brandAssets.portrait.src}
                alt={DOCTOR_CONFIG.brandAssets.portrait.alt}
                width={DOCTOR_CONFIG.brandAssets.portrait.width}
                height={DOCTOR_CONFIG.brandAssets.portrait.height}
                className="home-portrait-image"
                sizes="(max-width: 900px) 320px, 420px"
                priority
              />
            </div>
            <div className="home-portrait-card">
              <div className="home-portrait-identity">
                <strong>{DOCTOR_CONFIG.name}</strong>
                <span>{institutional.portraitSubtitle}</span>
                {institutional.credentialsLine && (
                  <span className="home-portrait-credentials">
                    {institutional.credentialsLine}
                  </span>
                )}
              </div>
              <span className="home-portrait-mark" aria-hidden="true">
                <Image
                  src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                  alt=""
                  aria-hidden="true"
                  width={26}
                  height={32}
                  style={{ width: "24px", height: "auto" }}
                />
              </span>
            </div>
          </aside>
        </div>
      </section>

      <section className="home-pillars-band" aria-label="Pilares do atendimento">
        <div className="container home-pillars">
          {CARE_PILLARS.map((pillar) => (
            <div key={pillar.index} className="home-pillar">
              <div className="home-pillar-top">
                <span className="home-pillar-index" aria-hidden="true">
                  {pillar.index}
                </span>
                <span className="icon-chip home-pillar-icon">
                  <SiteIcon name={pillar.icon} />
                </span>
              </div>
              <strong>{pillar.title}</strong>
              <p>{pillar.description}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="home-section home-topics" aria-labelledby="home-topics-title">
        <div className="container">
          <div className="home-section-head">
            <div className="home-section-head-copy">
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Áreas de acompanhamento
              </span>
              <h2 id="home-topics-title">
                Conteúdo educativo para apoiar decisões conscientes
              </h2>
              <p className="lead">
                Conheça os principais motivos de busca por avaliação psiquiátrica e entenda quando
                o acompanhamento médico pode ajudar.
              </p>
            </div>
            <Link href="/tratamentos" className="home-section-link">
              <span>Ver todas as áreas</span>
              <SiteIcon name="arrow-right" className="inline-action-arrow" />
            </Link>
          </div>

          <div className="home-topics-grid">
            {TREATMENTS.map((topic, index) => (
              <article key={topic.slug} className="home-topic-card">
                <div className="home-topic-card-top">
                  <span className="home-topic-icon">
                    <SiteIcon name={iconForTreatmentSlug(topic.slug)} className="site-icon-lg" />
                  </span>
                  <span className="home-topic-index" aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <span className="eyebrow">{topic.shortTitle}</span>
                <h3>{topic.title}</h3>
                <p>{topic.summary}</p>
                <div className="home-topic-card-footer">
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

      <section className="home-section home-journey" aria-labelledby="home-journey-title">
        <div className="container">
          <div className="home-section-head">
            <div className="home-section-head-copy">
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Como conduzimos o cuidado
              </span>
              <h2 id="home-journey-title">Etapas claras desde o primeiro encontro</h2>
              <p className="lead">
                Um percurso clínico previsível, sem pressa e orientado pela escuta atenta em cada
                fase do acompanhamento.
              </p>
            </div>
          </div>

          <ol className="home-steps">
            {CARE_STEPS.map((careStep) => (
              <li key={careStep.step} className="home-step">
                <span className="home-step-marker" aria-hidden="true">
                  <SiteIcon name={careStep.icon} />
                </span>
                <span className="home-step-label">
                  {careStep.step} • {careStep.stage}
                </span>
                <h3>{careStep.title}</h3>
                <p>{careStep.description}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="home-section home-about" aria-labelledby="home-about-title">
        <div className="container">
          <div className="home-about-band">
            <HomeAboutRingsVector />
            <span className="home-about-mark" aria-hidden="true">
              <Image
                src={DOCTOR_CONFIG.brandAssets.iconLogo.src}
                alt=""
                aria-hidden="true"
                width={36}
                height={44}
                style={{ height: "100%", width: "auto" }}
              />
            </span>
            <div className="home-about-body">
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Quem conduz o cuidado
              </span>
              <h2 id="home-about-title">{DOCTOR_CONFIG.name}</h2>
              <p>
                Acompanhamento clínico individualizado, com escuta qualificada, clareza diagnóstica
                e decisões terapêuticas compartilhadas.
              </p>
              <div className="home-about-meta">
                <span>{institutional.portraitSubtitle}</span>
                {institutional.credentialsLine && (
                  <span>{institutional.credentialsLine}</span>
                )}
              </div>
            </div>
            <div className="home-about-actions">
              <Link href="/sobre" className="button button-secondary">
                <span>Conhecer a abordagem clínica</span>
                <SiteIcon name="arrow-right" className="inline-action-arrow" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="home-section home-journal" aria-labelledby="home-journal-title">
        <div className="container">
          <div className="home-section-head">
            <div className="home-section-head-copy">
              <span className="eyebrow eyebrow-pill">
                <span className="eyebrow-dot" aria-hidden="true" />
                Leituras educativas
              </span>
              <h2 id="home-journal-title">
                Artigos sobre saúde mental e qualidade de vida
              </h2>
              <p className="lead">
                Conteúdos escritos para esclarecer dúvidas frequentes e apoiar decisões informadas
                sobre cuidado em saúde mental.
              </p>
            </div>
            <Link href="/blog" className="home-section-link">
              <span>Ver todos os conteúdos publicados</span>
              <SiteIcon name="arrow-right" className="inline-action-arrow" />
            </Link>
          </div>

          {featuredArticles.length === 0 ? (
            <div className="panel" role="status">
              <h3 style={{ fontSize: "var(--text-lg)" }}>Nenhum conteúdo publicado no momento</h3>
              <p style={{ color: "var(--color-ink-secondary)", marginTop: "var(--space-2)" }}>
                Os artigos educativos aparecem aqui assim que forem publicados pelo consultório.
              </p>
            </div>
          ) : (
            <div className="cards-grid cards-grid-3 home-journal-grid">
              {featuredArticles.map((article) => (
                <article
                  key={article.slug}
                  className="feature-card feature-card-interactive home-article-card"
                >
                  <div className="feature-card-top">
                    <span className="eyebrow">{article.category}</span>
                    <span className="icon-chip icon-chip-serene">
                      <SiteIcon name="book" />
                    </span>
                  </div>
                  <h3>{article.title}</h3>
                  <p style={{ color: "var(--color-ink-secondary)" }}>{article.summary}</p>
                  <div className="feature-card-footer">
                    <span className="feature-card-meta">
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
        </div>
      </section>

      <section className="home-cta-section">
        <div className="container">
          <div className="cta-banner home-cta">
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
