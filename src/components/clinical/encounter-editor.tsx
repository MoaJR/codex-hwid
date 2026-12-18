"use client";

import React, { useId, useState } from "react";
import { CheckCircle2, Lock, Save } from "lucide-react";
import { PanelDialog } from "@/components/dashboard/panel-dialog";
import { ClinicalStepUpForm } from "@/components/clinical/clinical-step-up-form";
import {
  CLINICAL_ADDENDUM_MAX_CHARS,
  CLINICAL_ENCOUNTER_FIELD_LIMITS,
} from "@/modules/clinical/encounter-content.mjs";

export interface ClinicalEncounterEditorInitial {
  id: string;
  patientId: string;
  status: "IN_PROGRESS" | "FINALIZED";
  version: number;
  finalizedAt: string | null;
  createdAt: string;
  content: Record<string, string> | null;
  addendums: Array<{ id: string; createdAt: string; text: string }>;
}

type FieldKey = "anamnese" | "exameEstadoMental" | "hipotesesDiagnosticas" | "conduta";
type BusyKind = "save" | "finalize" | "addendum";

type ApiEnvelope = {
  ok?: boolean;
  error?: string;
  message?: string;
  encounter?: { id?: string; version?: number; finalizedAt?: string | null };
  addendum?: { id?: string; createdAt?: string };
};

const FIELD_META: ReadonlyArray<{ key: FieldKey; label: string; hint: string }> = [
  {
    key: "anamnese",
    label: "Anamnese e evolução longitudinal",
    hint: "Queixa principal, história da doença atual, antecedentes psiquiátricos e familiares, sono, rotina e estressores.",
  },
  {
    key: "exameEstadoMental",
    label: "Exame do Estado Mental (EEM)",
    hint: "Apresentação, atitude, consciência, orientação, atenção, memória, sensopercepção, pensamento, humor e afeto, psicomotricidade e juízo crítico.",
  },
  {
    key: "hipotesesDiagnosticas",
    label: "Hipóteses diagnósticas",
    hint: "CID-10 ou CID-11 opcional, visível apenas ao médico responsável.",
  },
  {
    key: "conduta",
    label: "Conduta e plano terapêutico",
    hint: "Orientações, encaminhamentos e plano de acompanhamento.",
  },
];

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
    return "—";
  }
}

/**
 * Editor do Prontuário Eletrônico (Fase 6A).
 * - Rascunho (`IN_PROGRESS`) com versão otimista; finalização irreversível.
 * - Após `FINALIZED` o conteúdo é somente leitura e retificações ocorrem por adendo.
 * - Operações sensíveis pedem reautenticação recente (`STEP_UP_REQUIRED`) e repetem
 *   a ação automaticamente depois da confirmação da senha.
 */
export function EncounterEditor({
  initial,
  patientName,
}: {
  initial: ClinicalEncounterEditorInitial;
  patientName: string;
}) {
  const baseId = useId();
  const [status, setStatus] = useState<"IN_PROGRESS" | "FINALIZED">(initial.status);
  const [version, setVersion] = useState(initial.version);
  const [finalizedAt, setFinalizedAt] = useState<string | null>(initial.finalizedAt);
  const [fields, setFields] = useState<Record<FieldKey, string>>(() => ({
    anamnese: initial.content?.anamnese ?? "",
    exameEstadoMental: initial.content?.exameEstadoMental ?? "",
    hipotesesDiagnosticas: initial.content?.hipotesesDiagnosticas ?? "",
    conduta: initial.content?.conduta ?? "",
  }));
  const [addendums, setAddendums] = useState(initial.addendums);
  const [addendumText, setAddendumText] = useState("");
  const [busy, setBusy] = useState<BusyKind | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [confirmFinalize, setConfirmFinalize] = useState(false);
  const [stepUpOpen, setStepUpOpen] = useState(false);
  const [pendingKind, setPendingKind] = useState<BusyKind | null>(null);

  const isFinalized = status === "FINALIZED";

  function applyServerError(httpStatus: number, data: ApiEnvelope | null) {
    if (data?.error === "VERSION_CONFLICT") {
      setError(
        "Este prontuário foi atualizado em outra sessão. Recarregue a página antes de continuar."
      );
      return;
    }
    if (data?.error === "IMMUTABLE_ENCOUNTER") {
      setStatus("FINALIZED");
      setError("Prontuário finalizado não pode ser alterado. Recarregue a página para ver o estado atual.");
      return;
    }
    if (data?.error === "INTEGRITY_MISMATCH") {
      setError(
        "Não foi possível confirmar a integridade do prontuário. Nenhuma alteração foi aplicada."
      );
      return;
    }
    if (httpStatus === 429) {
      setError("Muitas operações em sequência. Aguarde um instante e tente novamente.");
      return;
    }
    setError(data?.message ?? "Não foi possível concluir a operação agora.");
  }

  async function handleSave() {
    if (busy) return;
    setBusy("save");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/clinical/encounters/${initial.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: fields, version }),
      });
      const data = (await res.json().catch(() => null)) as ApiEnvelope | null;
      if (res.ok && data?.ok && typeof data.encounter?.version === "number") {
        setVersion(data.encounter.version);
        setNotice("Rascunho salvo com segurança.");
        return;
      }
      if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
        setPendingKind("save");
        setStepUpOpen(true);
        return;
      }
      applyServerError(res.status, data);
    } catch {
      setError("Não foi possível salvar o rascunho agora. Verifique a conexão e tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function handleFinalize() {
    if (busy) return;
    setBusy("finalize");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/clinical/encounters/${initial.id}/finalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version }),
      });
      const data = (await res.json().catch(() => null)) as ApiEnvelope | null;
      if (res.ok && data?.ok && typeof data.encounter?.version === "number") {
        setStatus("FINALIZED");
        setVersion(data.encounter.version);
        setFinalizedAt(data.encounter.finalizedAt ?? null);
        setConfirmFinalize(false);
        setNotice(
          "Prontuário finalizado. O conteúdo agora é imutável; retificações são registradas por adendo."
        );
        return;
      }
      if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
        setConfirmFinalize(false);
        setPendingKind("finalize");
        setStepUpOpen(true);
        return;
      }
      setConfirmFinalize(false);
      applyServerError(res.status, data);
    } catch {
      setConfirmFinalize(false);
      setError("Não foi possível finalizar o prontuário agora. Verifique a conexão e tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function handleAddendum() {
    if (busy) return;
    const text = addendumText.trim();
    if (text.length === 0) {
      setError("Informe o texto do adendo antes de registrar.");
      return;
    }
    setBusy("addendum");
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/clinical/encounters/${initial.id}/addendums`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      const data = (await res.json().catch(() => null)) as ApiEnvelope | null;
      if (res.status === 201 && data?.ok && data.addendum?.id && data.addendum.createdAt) {
        setAddendums((prev) => [
          ...prev,
          { id: data.addendum!.id!, createdAt: data.addendum!.createdAt!, text },
        ]);
        setAddendumText("");
        setNotice("Adendo registrado e vinculado ao prontuário.");
        return;
      }
      if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
        setPendingKind("addendum");
        setStepUpOpen(true);
        return;
      }
      applyServerError(res.status, data);
    } catch {
      setError("Não foi possível registrar o adendo agora. Verifique a conexão e tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  function handleStepUpConfirmed() {
    const kind = pendingKind;
    setPendingKind(null);
    setStepUpOpen(false);
    setNotice("Sessão confirmada por 15 minutos.");
    if (kind === "save") void handleSave();
    else if (kind === "finalize") void handleFinalize();
    else if (kind === "addendum") void handleAddendum();
  }

  function closeConfirmFinalize() {
    if (busy === null) setConfirmFinalize(false);
  }

  function closeStepUp() {
    if (busy === null) {
      setStepUpOpen(false);
      setPendingKind(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-5)" }}>
      <section
        className="panel"
        aria-label="Estado do prontuário"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
      >
        <div className="action-cluster">
          <span className={`status-badge ${isFinalized ? "status-success" : "status-info"}`}>
            <span className="status-badge-dot" aria-hidden="true" />
            {isFinalized ? "Finalizado (imutável)" : "Rascunho"}
          </span>
          <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
            {patientName} · Versão {version} · Criado em {formatDateTimeSp(initial.createdAt)}
            {finalizedAt ? ` · Finalizado em ${formatDateTimeSp(finalizedAt)}` : ""}
          </span>
        </div>
        <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
          {isFinalized
            ? "O conteúdo finalizado não pode ser editado nem excluído. Correções e complementos são registrados como adendos vinculados."
            : "Salve o rascunho com frequência. Ao finalizar, o prontuário se torna imutável e passa a aceitar apenas adendos."}
        </p>
      </section>

      {notice && (
        <div className="context-notice context-notice-success" role="status" aria-live="polite">
          <p>{notice}</p>
        </div>
      )}
      {error && (
        <div className="context-notice context-notice-danger" role="alert">
          <p>{error}</p>
        </div>
      )}

      <form
        className="form-stack"
        onSubmit={(event) => {
          event.preventDefault();
          void handleSave();
        }}
        aria-label="Blocos do prontuário"
      >
        {FIELD_META.map((field) => {
          const id = `${baseId}-${field.key}`;
          const hintId = `${id}-hint`;
          const limit = CLINICAL_ENCOUNTER_FIELD_LIMITS[field.key];
          const value = fields[field.key];

          if (isFinalized) {
            return (
              <section key={field.key} className="field" aria-labelledby={`${id}-label`}>
                <h3
                  id={`${id}-label`}
                  className="field-label"
                  style={{ fontSize: "var(--text-base)" }}
                >
                  {field.label}
                </h3>
                <div
                  className="tinted-panel"
                  style={{
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    color: value ? undefined : "var(--color-ink-secondary)",
                  }}
                >
                  {value || "Sem registro neste bloco."}
                </div>
              </section>
            );
          }

          return (
            <div key={field.key} className="field">
              <label className="field-label" htmlFor={id}>
                {field.label}
              </label>
              <textarea
                id={id}
                name={field.key}
                className="field-textarea"
                rows={6}
                style={{ minHeight: "150px" }}
                maxLength={limit}
                value={value}
                onChange={(event) =>
                  setFields((prev) => ({ ...prev, [field.key]: event.target.value }))
                }
                aria-describedby={hintId}
                disabled={busy !== null}
              />
              <span className="field-hint" id={hintId}>
                {field.hint} Limite de {limit} caracteres · {value.length}/{limit}
              </span>
            </div>
          );
        })}

        {!isFinalized && (
          <div className="action-cluster">
            <button type="submit" className="button" disabled={busy !== null} aria-busy={busy === "save"}>
              <Save className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>{busy === "save" ? "Salvando..." : "Salvar rascunho"}</span>
            </button>
            <button
              type="button"
              className="button button-secondary"
              disabled={busy !== null}
              onClick={() => setConfirmFinalize(true)}
            >
              <Lock className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>Finalizar prontuário</span>
            </button>
          </div>
        )}
      </form>

      {!isFinalized ? (
        <div className="context-notice">
          <p>
            Adendos ficam disponíveis após a finalização do prontuário. Enquanto o registro está em
            rascunho, edite os blocos acima.
          </p>
        </div>
      ) : (
        <section
          className="panel"
          aria-labelledby="titulo-adendos-prontuario"
          style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <h2 id="titulo-adendos-prontuario" style={{ fontSize: "var(--text-lg)" }}>
              Adendos
            </h2>
            <p className="muted">
              Retificações e complementos são aditivos, com carimbo de data e hora, e não alteram o
              conteúdo original finalizado.
            </p>
          </div>

          {addendums.length === 0 ? (
            <p className="muted">Nenhum adendo registrado até o momento.</p>
          ) : (
            <ul
              style={{
                listStyle: "none",
                padding: 0,
                margin: 0,
                display: "flex",
                flexDirection: "column",
                gap: "var(--space-3)",
              }}
            >
              {addendums.map((addendum) => (
                <li key={addendum.id} className="soft-panel">
                  <span className="eyebrow">{formatDateTimeSp(addendum.createdAt)}</span>
                  <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", marginTop: "var(--space-2)" }}>
                    {addendum.text}
                  </p>
                </li>
              ))}
            </ul>
          )}

          <form
            className="form-stack"
            onSubmit={(event) => {
              event.preventDefault();
              void handleAddendum();
            }}
            aria-label="Registrar adendo"
          >
            <div className="field">
              <label className="field-label" htmlFor={`${baseId}-addendum`}>
                Novo adendo
              </label>
              <textarea
                id={`${baseId}-addendum`}
                className="field-textarea"
                rows={4}
                maxLength={CLINICAL_ADDENDUM_MAX_CHARS}
                value={addendumText}
                onChange={(event) => setAddendumText(event.target.value)}
                aria-describedby={`${baseId}-addendum-hint`}
                disabled={busy !== null}
              />
              <span className="field-hint" id={`${baseId}-addendum-hint`}>
                Limite de {CLINICAL_ADDENDUM_MAX_CHARS} caracteres · {addendumText.length}/
                {CLINICAL_ADDENDUM_MAX_CHARS}
              </span>
            </div>
            <div className="action-cluster">
              <button
                type="submit"
                className="button button-secondary"
                disabled={busy !== null}
                aria-busy={busy === "addendum"}
              >
                <CheckCircle2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>{busy === "addendum" ? "Registrando..." : "Registrar adendo"}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      <PanelDialog
        open={confirmFinalize}
        onClose={closeConfirmFinalize}
        eyebrow="Confirmação"
        title="Finalizar prontuário"
        description="Esta ação é irreversível. Depois de finalizar, o conteúdo não poderá ser editado nem excluído; correções serão registradas por adendo."
        footer={
          <div className="action-cluster">
            <button
              type="button"
              className="button button-secondary"
              onClick={closeConfirmFinalize}
              disabled={busy !== null}
            >
              Continuar editando
            </button>
            <button
              type="button"
              className="button button-danger"
              onClick={() => void handleFinalize()}
              disabled={busy !== null}
              aria-busy={busy === "finalize"}
            >
              <Lock className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>{busy === "finalize" ? "Finalizando..." : "Finalizar e bloquear edição"}</span>
            </button>
          </div>
        }
      >
        <p className="muted">
          Versão atual do registro: v{version}. Você poderá consultar e complementar o prontuário
          depois por meio de adendos.
        </p>
      </PanelDialog>

      <PanelDialog
        open={stepUpOpen}
        onClose={closeStepUp}
        eyebrow="Reforço de autenticação"
        title="Confirme sua senha atual"
        description="Operações no prontuário exigem confirmação recente da sua senha. A confirmação vale por 15 minutos nesta sessão."
      >
        <ClinicalStepUpForm submitLabel="Confirmar e continuar" onConfirmed={handleStepUpConfirmed} />
      </PanelDialog>
    </div>
  );
}
