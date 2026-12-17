import type { Metadata } from "next";
import Link from "next/link";
import { SiteShell } from "@/components/site/site-shell";
import { SiteIcon } from "@/components/site/site-icons";
import { SubtleHorizonVector } from "@/components/site/site-illustrations";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { getPublicInstitutionalSettings } from "@/modules/settings/settings-store";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Contato e orientações",
  description:
    "Informações institucionais de contato do consultório Dr. Douglas Vaz e orientações para situações de urgência.",
};

export default async function ContatoPage() {
  const institutional = await getPublicInstitutionalSettings();
  const { contact } = institutional;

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
            Atendimento institucional
          </span>
          <h1>Contato e orientações</h1>
          <p className="lead">
            Informações sobre canais de atendimento administrativo do consultório e encaminhamento
            correto em situações de urgência.
          </p>
        </div>
      </section>

      <section className="section">
        <div className="container cards-grid cards-grid-2">
          <div className="panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
              <span className="icon-chip icon-chip-lg">
                <SiteIcon name="listening" className="site-icon-lg" />
              </span>
              <h2 style={{ fontSize: "var(--text-xl)" }}>Canais do consultório</h2>
            </div>

            {contact.hasConfirmedContact ? (
              <ul className="contact-details-list" aria-label="Canais oficiais de atendimento">
                {contact.phone && (
                  <li className="contact-detail-item">
                    <span className="contact-detail-label">Telefone / Recepção</span>
                    {contact.phoneHref ? (
                      <a href={contact.phoneHref} className="contact-detail-value">
                        {contact.phone}
                      </a>
                    ) : (
                      <span className="contact-detail-value">{contact.phone}</span>
                    )}
                  </li>
                )}

                {contact.email && (
                  <li className="contact-detail-item">
                    <span className="contact-detail-label">E-mail administrativo</span>
                    <a href={`mailto:${contact.email}`} className="contact-detail-value">
                      {contact.email}
                    </a>
                  </li>
                )}

                {contact.addressLines.length > 0 && (
                  <li className="contact-detail-item">
                    <span className="contact-detail-label">Endereço do consultório</span>
                    <div className="contact-detail-value">
                      {contact.addressLines.map((line, idx) => (
                        <span key={idx} style={{ display: "block" }}>
                          {line}
                        </span>
                      ))}
                    </div>
                  </li>
                )}

                {contact.hoursLines.length > 0 && (
                  <li className="contact-detail-item">
                    <span className="contact-detail-label">Horários de atendimento</span>
                    <div className="contact-detail-value">
                      {contact.hoursLines.map((line, idx) => (
                        <span key={idx} style={{ display: "block" }}>
                          {line}
                        </span>
                      ))}
                    </div>
                  </li>
                )}
              </ul>
            ) : (
              <p style={{ color: "var(--color-ink-secondary)" }}>
                {DOCTOR_CONFIG.contactPendingNote}
              </p>
            )}

            <p className="muted">
              Por segurança e privacidade, não envie relatos clínicos, exames ou documentos pessoais
              antes da orientação formal da equipe.
            </p>
            <div style={{ marginTop: "auto", paddingTop: "var(--space-2)" }}>
              <Link href="/login" className="button button-secondary">
                <SiteIcon name="portal" className="site-icon-sm" />
                <span>Já possuo conta ativa</span>
              </Link>
            </div>
          </div>

          <div className="context-notice context-notice-warning" role="region" aria-label="Orientação para urgências">
            <div className="context-notice-header">
              <span className="icon-chip icon-chip-warning">
                <SiteIcon name="phone-alert" />
              </span>
              <strong>Situações de urgência e crise</strong>
            </div>
            <p>
              O consultório não funciona como pronto-socorro ou plantão 24 horas. Em caso de risco
              imediato ou emergência médica, procure o serviço hospitalar de urgência mais próximo
              ou acione o <strong>SAMU pelo telefone 192</strong>.
            </p>
            <p>
              Para apoio emocional gratuito 24 horas em todo o Brasil, o Centro de Valorização da
              Vida (CVV) atende pelo telefone <strong>188</strong>.
            </p>
          </div>
        </div>
      </section>
    </SiteShell>
  );
}
