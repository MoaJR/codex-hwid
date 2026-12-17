"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Award,
  Building2,
  CheckCircle2,
  Clock,
  RotateCcw,
  Save,
  ShieldCheck,
} from "lucide-react";
import { DOCTOR_CONFIG } from "@/config/doctor";
import type { AdminInstitutionalSettingsDto } from "@/modules/settings/settings-store";
import {
  buildPublicInstitutionalView,
  isValidInstitutionalEmail,
  PROFESSIONAL_TITLE_MODES,
  type ProfessionalTitleModeValue,
} from "@/modules/settings/institutional.mjs";

function formatDateTimePtBr(iso: string | null): string | null {
  if (!iso) return null;
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return null;
  }
}

export function InstitutionalSettingsForm({
  initialSettings,
}: {
  initialSettings: AdminInstitutionalSettingsDto;
}) {
  const router = useRouter();
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  const [savedSnapshot, setSavedSnapshot] =
    useState<AdminInstitutionalSettingsDto>(initialSettings);

  const [professionalTitleMode, setProfessionalTitleMode] =
    useState<ProfessionalTitleModeValue>(initialSettings.professionalTitleMode);
  const [crm, setCrm] = useState(initialSettings.crm);
  const [rqe, setRqe] = useState(initialSettings.rqe);
  const [biography, setBiography] = useState(initialSettings.biography);
  const [contactEmail, setContactEmail] = useState(initialSettings.contactEmail);
  const [contactPhone, setContactPhone] = useState(initialSettings.contactPhone);
  const [clinicAddress, setClinicAddress] = useState(initialSettings.clinicAddress);
  const [serviceHours, setServiceHours] = useState(initialSettings.serviceHours);
  const [lgpdContactEmail, setLgpdContactEmail] = useState(
    initialSettings.lgpdContactEmail
  );
  const [lgpdControllerName, setLgpdControllerName] = useState(
    initialSettings.lgpdControllerName
  );

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [errorField, setErrorField] = useState<
    "contactEmail" | "lgpdContactEmail" | null
  >(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isPostgrad =
    professionalTitleMode === PROFESSIONAL_TITLE_MODES.POSTGRAD_PSYCHIATRY;

  const livePreview = useMemo(
    () =>
      buildPublicInstitutionalView(
        {
          professionalTitleMode,
          crm,
          rqe,
          biography,
          contactEmail,
          contactPhone,
          clinicAddress,
          serviceHours,
          lgpdContactEmail,
          lgpdControllerName,
        },
        { name: DOCTOR_CONFIG.name }
      ),
    [
      professionalTitleMode,
      crm,
      rqe,
      biography,
      contactEmail,
      contactPhone,
      clinicAddress,
      serviceHours,
      lgpdContactEmail,
      lgpdControllerName,
    ]
  );

  const isDirty =
    professionalTitleMode !== savedSnapshot.professionalTitleMode ||
    crm !== savedSnapshot.crm ||
    rqe !== savedSnapshot.rqe ||
    biography !== savedSnapshot.biography ||
    contactEmail !== savedSnapshot.contactEmail ||
    contactPhone !== savedSnapshot.contactPhone ||
    clinicAddress !== savedSnapshot.clinicAddress ||
    serviceHours !== savedSnapshot.serviceHours ||
    lgpdContactEmail !== savedSnapshot.lgpdContactEmail ||
    lgpdControllerName !== savedSnapshot.lgpdControllerName;

  function scrollFeedbackIntoView() {
    window.requestAnimationFrame(() => {
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      feedbackRef.current?.scrollIntoView({
        behavior: prefersReduced ? "auto" : "smooth",
        block: "nearest",
      });
    });
  }

  function handleResetToSaved() {
    setProfessionalTitleMode(savedSnapshot.professionalTitleMode);
    setCrm(savedSnapshot.crm);
    setRqe(savedSnapshot.rqe);
    setBiography(savedSnapshot.biography);
    setContactEmail(savedSnapshot.contactEmail);
    setContactPhone(savedSnapshot.contactPhone);
    setClinicAddress(savedSnapshot.clinicAddress);
    setServiceHours(savedSnapshot.serviceHours);
    setLgpdContactEmail(savedSnapshot.lgpdContactEmail);
    setLgpdControllerName(savedSnapshot.lgpdControllerName);
    setErrorMsg(null);
    setErrorField(null);
  }

  function handleToggleQualification() {
    setProfessionalTitleMode((prev) =>
      prev === PROFESSIONAL_TITLE_MODES.PSYCHIATRIST
        ? PROFESSIONAL_TITLE_MODES.POSTGRAD_PSYCHIATRY
        : PROFESSIONAL_TITLE_MODES.PSYCHIATRIST
    );
    setSuccessMsg(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setErrorMsg(null);
    setErrorField(null);
    setSuccessMsg(null);

    const trimmedContactEmail = contactEmail.trim();
    if (
      trimmedContactEmail.length > 0 &&
      !isValidInstitutionalEmail(trimmedContactEmail)
    ) {
      setErrorField("contactEmail");
      setErrorMsg(
        "Informe um endereço válido para o e-mail institucional de atendimento."
      );
      scrollFeedbackIntoView();
      return;
    }

    const trimmedLgpdEmail = lgpdContactEmail.trim();
    if (
      trimmedLgpdEmail.length > 0 &&
      !isValidInstitutionalEmail(trimmedLgpdEmail)
    ) {
      setErrorField("lgpdContactEmail");
      setErrorMsg(
        "Informe um endereço válido para o e-mail oficial do titular (LGPD)."
      );
      scrollFeedbackIntoView();
      return;
    }

    setSaving(true);
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          professionalTitleMode,
          crm,
          rqe,
          biography,
          contactEmail: trimmedContactEmail,
          contactPhone,
          clinicAddress,
          serviceHours,
          lgpdContactEmail: trimmedLgpdEmail,
          lgpdControllerName,
          version: savedSnapshot.version,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | {
            ok?: boolean;
            message?: string;
            error?: string;
            settings?: AdminInstitutionalSettingsDto;
          }
        | null;

      if (!response.ok || !payload?.ok || !payload.settings) {
        setErrorMsg(
          payload?.message ??
            "Não foi possível salvar as configurações institucionais."
        );
        if (response.status === 409) {
          router.refresh();
        }
        scrollFeedbackIntoView();
        return;
      }

      const next = payload.settings;
      setSavedSnapshot(next);
      setProfessionalTitleMode(next.professionalTitleMode);
      setCrm(next.crm);
      setRqe(next.rqe);
      setBiography(next.biography);
      setContactEmail(next.contactEmail);
      setContactPhone(next.contactPhone);
      setClinicAddress(next.clinicAddress);
      setServiceHours(next.serviceHours);
      setLgpdContactEmail(next.lgpdContactEmail);
      setLgpdControllerName(next.lgpdControllerName);
      setSuccessMsg(
        "Configurações institucionais salvas e aplicadas imediatamente às páginas públicas."
      );
      router.refresh();
      scrollFeedbackIntoView();
    } catch {
      setErrorMsg("Falha de conexão com o servidor. Tente novamente.");
      scrollFeedbackIntoView();
    } finally {
      setSaving(false);
    }
  }

  const lastUpdatedLabel = formatDateTimePtBr(savedSnapshot.updatedAt);

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      <div ref={feedbackRef}>
        {errorMsg && (
          <div
            id="inst-settings-error"
            className="context-notice context-notice-danger"
            role="alert"
          >
            <p className="form-error">{errorMsg}</p>
          </div>
        )}

        {successMsg && (
          <div
            className="context-notice context-notice-success"
            role="status"
            aria-live="polite"
          >
            <p style={{ fontWeight: 600 }}>{successMsg}</p>
          </div>
        )}
      </div>

      <div className="workspace-split">
        <div className="workspace-main">
          <section
            className="panel"
            aria-labelledby="titulo-secao-qualificacao"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}
          >
            <div className="settings-section-header">
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                <span className="icon-chip">
                  <Award className="site-icon" aria-hidden="true" focusable="false" />
                </span>
                <div>
                  <h2 id="titulo-secao-qualificacao" style={{ fontSize: "var(--text-lg)" }}>
                    1. Titulação e apresentação profissional
                  </h2>
                  <p className="muted">
                    Exibidos na página inicial, em <code>/sobre</code> e no rodapé institucional.
                  </p>
                </div>
              </div>

              <span
                className={
                  livePreview.completion.credentialsReady
                    ? "status-badge status-success"
                    : "status-badge status-warning"
                }
              >
                <span className="status-badge-dot" aria-hidden="true" />
                {livePreview.completion.credentialsReady
                  ? "Credenciais preenchidas"
                  : "Aguardando preenchimento"}
              </span>
            </div>

            <div className="settings-toggle-card">
              <div className="settings-toggle-row">
                <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
                  <strong style={{ color: "var(--brand-deep)" }}>
                    Modo de titulação pública
                  </strong>
                  <span id="dica-toggle-titulacao" className="muted">
                    Alterne entre <strong>Psiquiatra</strong> e{" "}
                    <strong>Pós Graduado em Psiquiatria</strong> em todo o site.
                  </span>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={isPostgrad}
                  aria-label="Alternar titulação pública entre Psiquiatra e Pós Graduado em Psiquiatria"
                  aria-describedby="dica-toggle-titulacao"
                  className="settings-switch-btn"
                  onClick={handleToggleQualification}
                  disabled={saving}
                >
                  <span className="settings-switch-track" aria-hidden="true">
                    <span className="settings-switch-thumb" />
                  </span>
                  <span>{livePreview.titleLabel}</span>
                </button>
              </div>

              <div
                className="settings-mode-pills"
                role="group"
                aria-label="Escolher titulação diretamente"
              >
                <button
                  type="button"
                  className="settings-mode-pill"
                  aria-pressed={!isPostgrad}
                  disabled={saving}
                  onClick={() => {
                    setProfessionalTitleMode(PROFESSIONAL_TITLE_MODES.PSYCHIATRIST);
                    setSuccessMsg(null);
                  }}
                >
                  <span>Psiquiatra</span>
                  {!isPostgrad && (
                    <CheckCircle2
                      className="site-icon-sm"
                      aria-hidden="true"
                      focusable="false"
                    />
                  )}
                </button>

                <button
                  type="button"
                  className="settings-mode-pill"
                  aria-pressed={isPostgrad}
                  disabled={saving}
                  onClick={() => {
                    setProfessionalTitleMode(PROFESSIONAL_TITLE_MODES.POSTGRAD_PSYCHIATRY);
                    setSuccessMsg(null);
                  }}
                >
                  <span>Pós Graduado em Psiquiatria</span>
                  {isPostgrad && (
                    <CheckCircle2
                      className="site-icon-sm"
                      aria-hidden="true"
                      focusable="false"
                    />
                  )}
                </button>
              </div>
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="inst-crm" className="field-label">
                  Registro CRM (com UF)
                </label>
                <input
                  id="inst-crm"
                  type="text"
                  maxLength={60}
                  placeholder="Ex.: CRM-SP 000000"
                  value={crm}
                  onChange={(e) => setCrm(e.target.value)}
                  className="field-input"
                  disabled={saving}
                />
                <span className="field-hint">
                  Deixe em branco enquanto aguardar confirmação oficial.
                </span>
              </div>

              <div className="field">
                <label htmlFor="inst-rqe" className="field-label">
                  Registro de Qualificação de Especialista (RQE)
                </label>
                <input
                  id="inst-rqe"
                  type="text"
                  maxLength={60}
                  placeholder="Ex.: RQE 00000"
                  value={rqe}
                  onChange={(e) => setRqe(e.target.value)}
                  className="field-input"
                  aria-describedby="inst-rqe-hint"
                  disabled={saving}
                />
                <span id="inst-rqe-hint" className="field-hint">
                  {isPostgrad
                    ? "No modo Pós Graduado em Psiquiatria, o RQE fica oculto no site público (mas permanece salvo)."
                    : "Exibido ao lado do CRM quando o modo Psiquiatra estiver ativo."}
                </span>
              </div>
            </div>

            <div className="field">
              <label htmlFor="inst-biography" className="field-label">
                Minibiografia e formação acadêmica
              </label>
              <textarea
                id="inst-biography"
                rows={5}
                maxLength={2400}
                placeholder="Descreva a formação acadêmica, trajetória clínica e atuação profissional confirmada pelo Dr. Douglas Vaz. Use quebras de linha para separar parágrafos."
                value={biography}
                onChange={(e) => setBiography(e.target.value)}
                className="field-textarea"
                aria-describedby="inst-biography-hint"
                disabled={saving}
              />
              <span id="inst-biography-hint" className="field-hint">
                {biography.length}/2400 caracteres • Renderizado em parágrafos seguros na página{" "}
                <code>/sobre</code>.
              </span>
            </div>
          </section>

          <section
            className="panel"
            aria-labelledby="titulo-secao-contato"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}
          >
            <div className="settings-section-header">
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                <span className="icon-chip icon-chip-serene">
                  <Building2 className="site-icon" aria-hidden="true" focusable="false" />
                </span>
                <div>
                  <h2 id="titulo-secao-contato" style={{ fontSize: "var(--text-lg)" }}>
                    2. Canais de atendimento, endereço e horários
                  </h2>
                  <p className="muted">
                    Exibidos na página pública <code>/contato</code>.
                  </p>
                </div>
              </div>

              <span
                className={
                  livePreview.completion.contactReady
                    ? "status-badge status-success"
                    : "status-badge status-warning"
                }
              >
                <span className="status-badge-dot" aria-hidden="true" />
                {livePreview.completion.contactReady
                  ? "Canais preenchidos"
                  : "Aguardando confirmação"}
              </span>
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="inst-contact-email" className="field-label">
                  E-mail institucional de atendimento
                </label>
                <input
                  id="inst-contact-email"
                  type="email"
                  inputMode="email"
                  maxLength={180}
                  placeholder="atendimento@drdouglasvaz.com.br"
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  className="field-input"
                  aria-invalid={errorField === "contactEmail" ? "true" : undefined}
                  aria-describedby={
                    errorField === "contactEmail" ? "inst-settings-error" : undefined
                  }
                  disabled={saving}
                />
              </div>

              <div className="field">
                <label htmlFor="inst-contact-phone" className="field-label">
                  Telefone ou WhatsApp da recepção
                </label>
                <input
                  id="inst-contact-phone"
                  type="tel"
                  inputMode="tel"
                  maxLength={60}
                  placeholder="Ex.: (11) 90000-0000"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  className="field-input"
                  disabled={saving}
                />
              </div>
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="inst-clinic-address" className="field-label">
                  Endereço do consultório
                </label>
                <textarea
                  id="inst-clinic-address"
                  rows={3}
                  maxLength={400}
                  placeholder="Logradouro, número, complemento, bairro e cidade/UF"
                  value={clinicAddress}
                  onChange={(e) => setClinicAddress(e.target.value)}
                  className="field-textarea"
                  disabled={saving}
                />
              </div>

              <div className="field">
                <label htmlFor="inst-service-hours" className="field-label">
                  Horários de atendimento administrativo
                </label>
                <textarea
                  id="inst-service-hours"
                  rows={3}
                  maxLength={300}
                  placeholder="Ex.: Segunda a sexta-feira, das 9h às 18h"
                  value={serviceHours}
                  onChange={(e) => setServiceHours(e.target.value)}
                  className="field-textarea"
                  disabled={saving}
                />
              </div>
            </div>
          </section>

          <section
            className="panel"
            aria-labelledby="titulo-secao-lgpd"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}
          >
            <div className="settings-section-header">
              <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)" }}>
                <span className="icon-chip">
                  <ShieldCheck className="site-icon" aria-hidden="true" focusable="false" />
                </span>
                <div>
                  <h2 id="titulo-secao-lgpd" style={{ fontSize: "var(--text-lg)" }}>
                    3. Governança e canal oficial do titular (LGPD — D1)
                  </h2>
                  <p className="muted">
                    Exibidos na seção 1 da página <code>/privacidade</code>.
                  </p>
                </div>
              </div>

              <span
                className={
                  livePreview.completion.lgpdReady
                    ? "status-badge status-success"
                    : "status-badge status-warning"
                }
              >
                <span className="status-badge-dot" aria-hidden="true" />
                {livePreview.completion.lgpdReady
                  ? "Canal oficial ativo"
                  : "Em confirmação"}
              </span>
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="inst-lgpd-controller" className="field-label">
                  Controlador e responsável (DPO)
                </label>
                <input
                  id="inst-lgpd-controller"
                  type="text"
                  maxLength={160}
                  placeholder={DOCTOR_CONFIG.name}
                  value={lgpdControllerName}
                  onChange={(e) => setLgpdControllerName(e.target.value)}
                  className="field-input"
                  disabled={saving}
                />
                <span className="field-hint">
                  Se deixado em branco, exibe <strong>{DOCTOR_CONFIG.name}</strong>.
                </span>
              </div>

              <div className="field">
                <label htmlFor="inst-lgpd-email" className="field-label">
                  E-mail oficial exclusivo para direitos do titular (LGPD)
                </label>
                <input
                  id="inst-lgpd-email"
                  type="email"
                  inputMode="email"
                  maxLength={180}
                  placeholder="privacidade@drdouglasvaz.com.br"
                  value={lgpdContactEmail}
                  onChange={(e) => setLgpdContactEmail(e.target.value)}
                  className="field-input"
                  aria-invalid={errorField === "lgpdContactEmail" ? "true" : undefined}
                  aria-describedby={
                    errorField === "lgpdContactEmail"
                      ? "inst-settings-error"
                      : "inst-lgpd-email-hint"
                  }
                  disabled={saving}
                />
                <span id="inst-lgpd-email-hint" className="field-hint">
                  Obrigatório antes de iniciar operação com dados reais de pacientes.
                </span>
              </div>
            </div>
          </section>
        </div>

        <div className="workspace-aside workspace-aside-sticky">
          <section
            className="panel"
            aria-labelledby="titulo-preview-institucional"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
          >
            <h2 id="titulo-preview-institucional" style={{ fontSize: "var(--text-lg)" }}>
              Pré-visualização pública
            </h2>

            <div className="settings-preview-box">
              <span className="settings-preview-eyebrow">Legenda pública do retrato</span>
              <span className="settings-preview-name">{DOCTOR_CONFIG.name}</span>
              <span className="settings-preview-role">{livePreview.portraitSubtitle}</span>
              {livePreview.credentialsLine && (
                <span className="settings-preview-role">{livePreview.credentialsLine}</span>
              )}
            </div>

            <ul className="password-checklist" aria-label="Resumo das pendências institucionais">
              <li
                className={
                  livePreview.completion.credentialsReady
                    ? "password-check-item password-check-item-ok"
                    : "password-check-item"
                }
              >
                {livePreview.completion.credentialsReady ? (
                  <CheckCircle2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                ) : (
                  <Clock className="site-icon-sm" aria-hidden="true" focusable="false" />
                )}
                <span>Credenciais / biografia (/sobre)</span>
              </li>

              <li
                className={
                  livePreview.completion.contactReady
                    ? "password-check-item password-check-item-ok"
                    : "password-check-item"
                }
              >
                {livePreview.completion.contactReady ? (
                  <CheckCircle2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                ) : (
                  <Clock className="site-icon-sm" aria-hidden="true" focusable="false" />
                )}
                <span>Canais de contato (/contato)</span>
              </li>

              <li
                className={
                  livePreview.completion.lgpdReady
                    ? "password-check-item password-check-item-ok"
                    : "password-check-item"
                }
              >
                {livePreview.completion.lgpdReady ? (
                  <CheckCircle2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                ) : (
                  <Clock className="site-icon-sm" aria-hidden="true" focusable="false" />
                )}
                <span>Canal oficial LGPD (/privacidade)</span>
              </li>
            </ul>

            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <button
                type="submit"
                className="button"
                disabled={saving}
                aria-busy={saving}
                style={{ width: "100%" }}
              >
                <Save className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>
                  {saving ? "Salvando configurações..." : "Salvar configurações"}
                </span>
              </button>

              {isDirty && (
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={saving}
                  onClick={handleResetToSaved}
                  style={{ width: "100%" }}
                >
                  <RotateCcw className="site-icon-sm" aria-hidden="true" focusable="false" />
                  <span>Descartar alterações não salvas</span>
                </button>
              )}
            </div>

            <p className="muted" style={{ fontSize: "var(--text-xs)" }}>
              {lastUpdatedLabel
                ? `Última atualização salva em ${lastUpdatedLabel} (v${savedSnapshot.version}).`
                : "Nenhuma alteração personalizada salva ainda (usando textos padrão de confirmação)."}
            </p>
          </section>
        </div>
      </div>
    </form>
  );
}

