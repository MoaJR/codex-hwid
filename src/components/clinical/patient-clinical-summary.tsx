"use client";

import React, { useId, useState } from "react";
import { ClipboardList, Lock, RefreshCw, Save } from "lucide-react";
import { ClinicalStepUpForm } from "@/components/clinical/clinical-step-up-form";
import { CLINICAL_SUMMARY_FIELD_LIMITS } from "@/modules/clinical/summary-content.mjs";

/**
 * Resumo clínico longitudinal do paciente (Fase 6A) — seção de `/painel/prontuarios`
 * com paciente selecionado.
 *
 * - Nada do conteúdo clínico vem no HTML inicial: a leitura acontece sob demanda em
 *   `GET /api/clinical/patients/[patientId]/summary`.
 * - Ler e salvar exigem sessão fresca (Gate G4-A). Em `403 STEP_UP_REQUIRED` o formulário
 *   de reautenticação existente retoma a ação pendente (abrir ou salvar).
 * - A versão otimista evita sobrescrever edição concorrente; nunca há delete destrutivo.
 */

type SummaryFieldKey = "alergias" | "comorbidades" | "medicacoesContinuas" | "alertasClinicos";

type SummaryContent = Record<SummaryFieldKey, string>;

type LoadState = "idle" | "loading" | "stepUp" | "ready" | "error";

type ApiEnvelope = {
  ok?: boolean;
  error?: string;
  message?: string;
  summary?: {
    exists?: boolean;
    version?: number;
    updatedAt?: string | null;
    content?: Record<string, string> | null;
    supportContacts?: Array<{ name?: string; relationship?: string; phone?: string }>;
  };
};

type SupportContactView = { name: string; relationship: string; phone: string };

function toSupportContacts(
  raw: Array<{ name?: string; relationship?: string; phone?: string }> | undefined
): SupportContactView[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => ({
      name: typeof entry?.name === "string" ? entry.name : "",
      relationship: typeof entry?.relationship === "string" ? entry.relationship : "",
      phone: typeof entry?.phone === "string" ? entry.phone : "",
    }))
    .filter((entry) => entry.name.length > 0 && entry.phone.length > 0);
}

const FIELD_META: ReadonlyArray<{ key: SummaryFieldKey; label: string; hint: string; rows: number }> = [
  {
    key: "alergias",
    label: "Alergias medicamentosas",
    hint: "Alergias conhecidas a medicamentos, com reação quando aplicável.",
    rows: 3,
  },
  {
    key: "comorbidades",
    label: "Comorbidades clínicas",
    hint: "Condições clínicas e psiquiátricas em acompanhamento.",
    rows: 3,
  },
  {
    key: "medicacoesContinuas",
    label: "Medicações contínuas em uso",
    hint: "Uso contínuo atual, com dose e frequência quando registradas.",
    rows: 3,
  },
  {
    key: "alertasClinicos",
    label: "Alertas clínicos",
    hint: "Pontos de atenção discretos para os próximos atendimentos.",
    rows: 2,
  },
];

const EMPTY_CONTENT: SummaryContent = {
  alergias: "",
  comorbidades: "",
  medicacoesContinuas: "",
  alertasClinicos: "",
};

function toContent(raw: Record<string, string> | null | undefined): SummaryContent {
  return {
    alergias: raw?.alergias ?? "",
    comorbidades: raw?.comorbidades ?? "",
    medicacoesContinuas: raw?.medicacoesContinuas ?? "",
    alertasClinicos: raw?.alertasClinicos ?? "",
  };
}

function formatDateTimeSp(iso: string | null): string {
  if (!iso) return "—";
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
    return "data indisponível";
  }
}

function openErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para abrir o resumo clínico.";
  if (status === 403) return "Operação restrita ao médico responsável.";
  if (status === 404) return "Paciente não encontrado.";
  if (status === 409 && code === "INTEGRITY_MISMATCH") {
    return "Não foi possível confirmar a integridade do resumo clínico. Nenhum dado foi exibido.";
  }
  if (status === 429) {
    return "Muitas operações em sequência. Aguarde um instante e tente novamente.";
  }
  if (status === 503) {
    return "Resumo clínico indisponível neste momento. Tente novamente depois.";
  }
  return "Não foi possível abrir o resumo clínico agora. Tente novamente.";
}

function saveErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para salvar o resumo clínico.";
  if (status === 403) return "Operação restrita ao médico responsável.";
  if (status === 404) return "Paciente não encontrado.";
  if (status === 409 && code === "VERSION_CONFLICT") {
    return "O resumo clínico foi atualizado em outra sessão. Recarregue antes de continuar.";
  }
  if (status === 409 && code === "INTEGRITY_MISMATCH") {
    return "Não foi possível confirmar a integridade do resumo clínico. Nenhuma alteração foi aplicada.";
  }
  if (status === 429) {
    return "Muitas operações em sequência. Aguarde um instante e tente novamente.";
  }
  if (status === 503) {
    return "Resumo clínico indisponível neste momento. Tente novamente depois.";
  }
  return "Não foi possível salvar o resumo clínico agora. Tente novamente.";
}

export function PatientClinicalSummary({ patientId }: { patientId: string }) {
  const baseId = useId();
  const [loadState, setLoadState] = useState<LoadState>("idle");
  const [fields, setFields] = useState<SummaryContent>(EMPTY_CONTENT);
  const [supportContacts, setSupportContacts] = useState<SupportContactView[]>([]);
  const [version, setVersion] = useState(0);
  const [updatedAt, setUpdatedAt] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [pendingAction, setPendingAction] = useState<"open" | "save" | null>(null);

  async function openSummary() {
    setLoadState("loading");
    setLoadError(null);
    setError(null);
    setNotice(null);
    setPendingAction("open");
    try {
      const res = await fetch(`/api/clinical/patients/${patientId}/summary`, {
        method: "GET",
        cache: "no-store",
      });
      const data = (await res.json().catch(() => null)) as ApiEnvelope | null;
      if (res.ok && data?.ok && data.summary) {
        setFields(toContent(data.summary.content ?? null));
        setSupportContacts(toSupportContacts(data.summary.supportContacts));
        setVersion(typeof data.summary.version === "number" ? data.summary.version : 0);
        setUpdatedAt(typeof data.summary.updatedAt === "string" ? data.summary.updatedAt : null);
        setPendingAction(null);
        setLoadState("ready");
        return;
      }
      if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
        setPendingAction("open");
        setLoadState("stepUp");
        return;
      }
      setPendingAction(null);
      setLoadError(openErrorMessage(res.status, data?.error));
      setLoadState("error");
    } catch {
      setPendingAction(null);
      setLoadError("Não foi possível abrir o resumo clínico agora. Tente novamente.");
      setLoadState("error");
    }
  }

  async function performSave() {
    if (saving) return;
    setError(null);
    setNotice(null);

    const hasContent = FIELD_META.some(({ key }) => fields[key].trim().length > 0);
    if (!hasContent) {
      setError("Preencha pelo menos um campo do resumo clínico antes de salvar.");
      return;
    }

    setSaving(true);
    setPendingAction("save");
    try {
      const res = await fetch(`/api/clinical/patients/${patientId}/summary`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: fields, version }),
      });
      const data = (await res.json().catch(() => null)) as ApiEnvelope | null;
      if (res.ok && data?.ok && data.summary) {
        if (typeof data.summary.version === "number") setVersion(data.summary.version);
        if (typeof data.summary.updatedAt === "string") setUpdatedAt(data.summary.updatedAt);
        setPendingAction(null);
        setNotice("Resumo clínico salvo.");
        return;
      }
      if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
        setPendingAction("save");
        setLoadState("stepUp");
        setError("Confirme sua senha atual para salvar o resumo clínico.");
        return;
      }
      setPendingAction(null);
      setError(saveErrorMessage(res.status, data?.error));
    } catch {
      setPendingAction(null);
      setError("Não foi possível salvar o resumo clínico agora. Tente novamente.");
    } finally {
      setSaving(false);
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void performSave();
  }

  function handleStepUpConfirmed() {
    const pending = pendingAction;
    if (pending === "save") {
      void performSave();
      return;
    }
    void openSummary();
  }

  const alertMessage = loadState === "error" ? loadError : error;

  return (
    <section
      className="panel"
      aria-labelledby="titulo-resumo-clinico-paciente"
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
        <span className="eyebrow">Resumo longitudinal</span>
        <h2 id="titulo-resumo-clinico-paciente" style={{ fontSize: "var(--text-lg)" }}>
          Resumo clínico do paciente
        </h2>
        <p className="muted">
          Alergias medicamentosas, comorbidades clínicas, medicações contínuas em uso e alertas
          clínicos. O conteúdo é cifrado no servidor, abrir e salvar exigem confirmação recente da
          sua senha e cada acesso é auditado sem texto clínico.
        </p>
      </div>

      <p
        className="muted"
        role="status"
        aria-live="polite"
        style={{ minHeight: "1.25rem", overflowWrap: "anywhere" }}
      >
        {notice ?? ""}
      </p>

      {alertMessage && (
        <div className="context-notice context-notice-danger" role="alert">
          <p>{alertMessage}</p>
        </div>
      )}

      {loadState === "idle" && (
        <div className="action-cluster">
          <button
            type="button"
            className="button"
            onClick={() => void openSummary()}
            aria-label="Abrir resumo clínico do paciente"
          >
            <ClipboardList className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Abrir resumo clínico</span>
          </button>
        </div>
      )}

      {loadState === "loading" && (
        <p className="muted" role="status" aria-live="polite" aria-busy="true">
          Carregando resumo clínico...
        </p>
      )}

      {loadState === "stepUp" && (
        <div
          className="soft-panel"
          style={{
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3)",
            maxWidth: "520px",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <h3 style={{ fontSize: "var(--text-md)" }}>Reforço de autenticação</h3>
            <p className="muted">
              Por se tratar de dado sensível de saúde, o resumo só é liberado após confirmar sua
              senha atual. A confirmação vale por 15 minutos nesta sessão.
            </p>
          </div>
          <ClinicalStepUpForm
            onConfirmed={handleStepUpConfirmed}
            submitLabel={
              pendingAction === "save" ? "Confirmar e salvar resumo" : "Confirmar e abrir resumo"
            }
          />
        </div>
      )}

      {loadState === "error" && (
        <div className="action-cluster">
          <button type="button" className="button button-secondary" onClick={() => void openSummary()}>
            <RefreshCw className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Tentar novamente</span>
          </button>
        </div>
      )}

      {loadState === "ready" && (
        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          <div className="action-cluster" style={{ flexWrap: "wrap" }}>
            <span className="status-badge status-info" style={{ width: "fit-content" }}>
              <Lock className="site-icon-sm" aria-hidden="true" focusable="false" />
              {version > 0 ? `Versão ${version}` : "Sem resumo registrado"}
            </span>
            {updatedAt && (
              <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
                Atualizado em {formatDateTimeSp(updatedAt)}
              </span>
            )}
          </div>

          {FIELD_META.map(({ key, label, hint, rows }) => {
            const fieldId = `${baseId}-${key}`;
            const hintId = `${fieldId}-hint`;
            const max = CLINICAL_SUMMARY_FIELD_LIMITS[key];
            const value = fields[key];
            return (
              <div className="field" key={key}>
                <label className="field-label" htmlFor={fieldId}>
                  {label}
                </label>
                <textarea
                  id={fieldId}
                  name={key}
                  className="field-textarea"
                  rows={rows}
                  maxLength={max}
                  value={value}
                  onChange={(event) =>
                    setFields((previous) => ({ ...previous, [key]: event.target.value }))
                  }
                  aria-describedby={hintId}
                  disabled={saving}
                />
                <span className="field-hint" id={hintId}>
                  {hint} ({value.length}/{max} caracteres)
                </span>
              </div>
            );
          })}

          <div
            className="soft-panel"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
          >
            <h3 style={{ fontSize: "var(--text-md)" }}>
              Contatos de apoio autorizados pelo paciente
            </h3>
            <p className="muted">
              Informados pelo próprio paciente no portal, com consentimento registrado. Contatos
              com consentimento revogado não aparecem aqui.
            </p>
            {supportContacts.length === 0 ? (
              <p className="muted">Nenhum contato de apoio ativo informado pelo paciente.</p>
            ) : (
              <ul
                style={{
                  margin: 0,
                  paddingLeft: "1.15rem",
                  display: "flex",
                  flexDirection: "column",
                  gap: "var(--space-1)",
                }}
              >
                {supportContacts.map((contact, index) => (
                  <li key={`${contact.name}-${index}`}>
                    <strong>{contact.name}</strong>
                    {contact.relationship ? ` — ${contact.relationship}` : ""} · {contact.phone}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="action-cluster" style={{ flexWrap: "wrap" }}>
            <button type="submit" className="button" disabled={saving} aria-busy={saving}>
              <Save className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>{saving ? "Salvando..." : "Salvar resumo clínico"}</span>
            </button>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => void openSummary()}
              disabled={saving}
            >
              <RefreshCw className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>Recarregar resumo</span>
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
