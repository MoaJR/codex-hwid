"use client";

import React, { useState } from "react";
import { FilePlus2, Printer, ShieldCheck } from "lucide-react";
import { ClinicalStepUpForm } from "@/components/clinical/clinical-step-up-form";
import {
  ISSUED_DOCUMENT_TYPE_DESCRIPTIONS,
  ISSUED_DOCUMENT_TYPE_LABELS,
  ISSUED_DOCUMENT_TYPE_LIMITS,
  ISSUED_DOCUMENT_TYPE_ORDER,
  type IssuedDocumentType,
} from "@/modules/clinical/issued-document-content.mjs";

/**
 * Documentos clínicos emitidos para impressão (Fase 6B) — seção de
 * `/painel/prontuarios` com paciente selecionado.
 *
 * - Sem assinatura eletrônica: o médico preenche, emite, imprime pelo navegador e
 *   assina/carimba fisicamente. O documento nunca afirma validade eletrônica.
 * - Emitir e imprimir exigem sessão fresca (Gate G4-A): em `403 STEP_UP_REQUIRED`
 *   o formulário de reautenticação existente retoma a ação pendente.
 * - A listagem mostra apenas metadados (tipo e data); o conteúdo só é buscado na
 *   rota de impressão autenticada e nunca fica no HTML inicial da página.
 */

export interface IssuedDocumentItem {
  id: string;
  type: IssuedDocumentType;
  createdAt: string;
}

type PrescriptionItemDraft = {
  medication: string;
  presentation: string;
  posology: string;
  quantity: string;
};

type FormState = {
  items: PrescriptionItemDraft[];
  guidance: string;
  bodyText: string;
  leaveDays: string;
  exams: string[];
  clinicalIndication: string;
  addressee: string;
};

const EMPTY_PRESCRIPTION_ITEM: PrescriptionItemDraft = {
  medication: "",
  presentation: "",
  posology: "",
  quantity: "",
};

const INITIAL_FORM: FormState = {
  items: [{ ...EMPTY_PRESCRIPTION_ITEM }],
  guidance: "",
  bodyText: "",
  leaveDays: "",
  exams: [""],
  clinicalIndication: "",
  addressee: "",
};

type PendingAction = { kind: "emit" } | { kind: "print"; id: string } | null;

function formatDateTimeSp(iso: string): string {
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

function typeLabel(type: string): string {
  return (
    (ISSUED_DOCUMENT_TYPE_LABELS as Record<string, string | undefined>)[type] ?? "Documento"
  );
}

function emitErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para emitir o documento.";
  if (status === 403) return "Operação restrita ao médico responsável.";
  if (status === 404) return "Paciente não encontrado.";
  if (status === 429) {
    return "Muitas operações em sequência. Aguarde um instante e tente novamente.";
  }
  if (status === 503) {
    return "Documentos emitidos indisponíveis neste momento. Tente novamente depois.";
  }
  if (code === "CONTENT_EMPTY" || code === "CONTENT_FIELD_INVALID" || code === "CONTENT_INVALID") {
    return "Revise os campos do documento antes de emitir.";
  }
  if (code === "INTEGRITY_MISMATCH") {
    return "Não foi possível confirmar a integridade do documento. Nada foi exibido.";
  }
  return "Não foi possível emitir o documento agora. Tente novamente.";
}

function printErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para imprimir o documento.";
  if (status === 403) return "Operação restrita ao médico responsável.";
  if (status === 404) return "Documento não encontrado.";
  if (status === 429) {
    return "Muitas impressões em sequência. Aguarde um instante e tente novamente.";
  }
  if (status === 503) {
    return "Documentos emitidos indisponíveis neste momento. Tente novamente depois.";
  }
  if (code === "INTEGRITY_MISMATCH") {
    return "Não foi possível confirmar a integridade do documento. Nada foi exibido.";
  }
  return "Não foi possível preparar a impressão agora. Tente novamente.";
}

type BuiltContent =
  | { ok: true; content: Record<string, unknown> }
  | { ok: false; message: string };

function buildContent(type: IssuedDocumentType, form: FormState): BuiltContent {
  switch (type) {
    case "SIMPLE_PRESCRIPTION": {
      const items = form.items
        .map((item) => ({
          medication: item.medication.trim(),
          presentation: item.presentation.trim(),
          posology: item.posology.trim(),
          quantity: item.quantity.trim(),
        }))
        .filter(
          (item) =>
            item.medication.length > 0 ||
            item.presentation.length > 0 ||
            item.posology.length > 0 ||
            item.quantity.length > 0
        );
      if (items.length === 0) {
        return { ok: false, message: "Informe ao menos um item da receita." };
      }
      if (items.some((item) => item.medication.length === 0 || item.posology.length === 0)) {
        return { ok: false, message: "Cada item precisa de medicamento e posologia." };
      }
      return { ok: true, content: { items, guidance: form.guidance } };
    }
    case "MEDICAL_CERTIFICATE": {
      if (form.bodyText.trim().length === 0) {
        return { ok: false, message: "Escreva o texto do atestado antes de emitir." };
      }
      const content: Record<string, unknown> = { bodyText: form.bodyText };
      const days = form.leaveDays.trim();
      if (days.length > 0) {
        if (!/^[0-9]{1,3}$/.test(days)) {
          return { ok: false, message: "Informe os dias de afastamento em número inteiro." };
        }
        const max = ISSUED_DOCUMENT_TYPE_LIMITS.MEDICAL_CERTIFICATE.leaveDaysMax;
        const parsedDays = Number(days);
        if (parsedDays < 1 || parsedDays > max) {
          return { ok: false, message: `Os dias de afastamento devem ficar entre 1 e ${max}.` };
        }
        content.leaveDays = parsedDays;
      }
      return { ok: true, content };
    }
    case "EXAM_REQUEST": {
      const exams = form.exams.map((exam) => exam.trim()).filter((exam) => exam.length > 0);
      if (exams.length === 0) {
        return { ok: false, message: "Informe ao menos um exame solicitado." };
      }
      return { ok: true, content: { exams, clinicalIndication: form.clinicalIndication } };
    }
    case "CLINICAL_REPORT": {
      if (form.bodyText.trim().length === 0) {
        return { ok: false, message: "Escreva o texto do laudo ou relatório antes de emitir." };
      }
      return { ok: true, content: { addressee: form.addressee, bodyText: form.bodyText } };
    }
    default:
      return { ok: false, message: "Tipo de documento inválido." };
  }
}

export function IssuedDocumentWorkspace({
  patientId,
  patientName,
  initialItems,
  unavailable = false,
  appointmentId = null,
}: {
  patientId: string;
  patientName: string;
  initialItems: IssuedDocumentItem[];
  unavailable?: boolean;
  appointmentId?: string | null;
}) {
  const [type, setType] = useState<IssuedDocumentType>("SIMPLE_PRESCRIPTION");
  const [form, setForm] = useState<FormState>(INITIAL_FORM);
  const [items, setItems] = useState<IssuedDocumentItem[]>(initialItems);
  const [busy, setBusy] = useState<"emit" | string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stepUpFor, setStepUpFor] = useState<PendingAction>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  const limits = ISSUED_DOCUMENT_TYPE_LIMITS[type];

  function update(patch: Partial<FormState>) {
    setForm((previous) => ({ ...previous, ...patch }));
  }

  function updateItem(index: number, patch: Partial<PrescriptionItemDraft>) {
    setForm((previous) => ({
      ...previous,
      items: previous.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, ...patch } : item
      ),
    }));
  }

  function updateExam(index: number, value: string) {
    setForm((previous) => ({
      ...previous,
      exams: previous.exams.map((exam, examIndex) => (examIndex === index ? value : exam)),
    }));
  }

  async function emitDocument() {
    if (busy !== null) return;
    setError(null);
    setNotice(null);
    setFallbackUrl(null);

    const built = buildContent(type, form);
    if (!built.ok) {
      setError(built.message);
      return;
    }

    setBusy("emit");
    try {
      const res = await fetch("/api/clinical/issued-documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          patientId,
          type,
          content: built.content,
          ...(appointmentId ? { appointmentId } : {}),
        }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; document?: IssuedDocumentItem }
        | null;

      if (res.ok && data?.ok && data.document?.id) {
        const created = data.document;
        setItems((current) => [created, ...current.filter((item) => item.id !== created.id)]);
        setForm(INITIAL_FORM);
        setStepUpFor(null);
        setNotice(
          "Documento emitido. Use “Abrir para impressão” na lista abaixo e imprima pelo navegador."
        );
        return;
      }
      if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
        setStepUpFor({ kind: "emit" });
        return;
      }
      setError(emitErrorMessage(res.status, data?.error));
    } catch {
      setError("Não foi possível emitir o documento agora. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function printDocument(documentId: string) {
    if (busy !== null) return;
    setError(null);
    setNotice(null);
    setFallbackUrl(null);
    setBusy(documentId);
    try {
      const res = await fetch(`/api/clinical/issued-documents/${documentId}/print`, {
        cache: "no-store",
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
          setStepUpFor({ kind: "print", id: documentId });
          return;
        }
        setError(printErrorMessage(res.status, data?.error));
        return;
      }

      const html = await res.text();
      const blob = new Blob([html], { type: "text/html;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const opened = window.open(url, "_blank");
      if (opened) {
        opened.opener = null;
        setNotice(
          "Documento aberto em nova aba. Use a impressão do navegador, assine e carimbe fisicamente."
        );
        window.setTimeout(() => URL.revokeObjectURL(url), 120_000);
      } else {
        setFallbackUrl(url);
        setNotice("Documento liberado para impressão. Use o link abaixo se a nova aba não abrir.");
      }
    } catch {
      setError("Não foi possível preparar a impressão agora. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  function handleStepUpConfirmed() {
    const pending = stepUpFor;
    setStepUpFor(null);
    if (!pending) return;
    if (pending.kind === "emit") {
      void emitDocument();
      return;
    }
    void printDocument(pending.id);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void emitDocument();
  }

  const stepUpLabel =
    stepUpFor?.kind === "emit" ? "Confirmar e emitir documento" : "Confirmar e abrir impressão";

  const formDisabled = busy !== null || stepUpFor !== null;

  return (
    <section
      className="panel"
      aria-labelledby="titulo-documentos-emitidos"
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
        <span className="eyebrow">Documentos para impressão</span>
        <h2 id="titulo-documentos-emitidos" style={{ fontSize: "var(--text-lg)" }}>
          Documentos emitidos
        </h2>
        <p className="muted">
          Preencha o documento, emita e imprima pelo navegador para assinatura e carimbo
          físicos. O sistema não realiza assinatura eletrônica: a validade vem do papel
          impresso, assinado e carimbado por você.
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

      {error && (
        <div className="context-notice context-notice-danger" role="alert">
          <p>{error}</p>
        </div>
      )}

      {fallbackUrl && (
        <p>
          <a
            href={fallbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="button button-secondary"
          >
            <Printer className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Abrir documento para impressão</span>
          </a>
        </p>
      )}

      {stepUpFor && (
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
              Por se tratar de documento clínico, emitir e imprimir exigem confirmar sua senha
              atual. A confirmação vale por 15 minutos nesta sessão.
            </p>
          </div>
          <ClinicalStepUpForm onConfirmed={handleStepUpConfirmed} submitLabel={stepUpLabel} />
        </div>
      )}

      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label className="field-label" htmlFor="doc-emitido-tipo">
            Tipo de documento
          </label>
          <select
            id="doc-emitido-tipo"
            name="type"
            className="field-select"
            value={type}
            onChange={(event) => {
              setType(event.target.value as IssuedDocumentType);
              setError(null);
              setNotice(null);
            }}
            disabled={formDisabled}
          >
            {ISSUED_DOCUMENT_TYPE_ORDER.map((option) => (
              <option key={option} value={option}>
                {ISSUED_DOCUMENT_TYPE_LABELS[option]}
              </option>
            ))}
          </select>
          <span className="field-hint">
            {ISSUED_DOCUMENT_TYPE_DESCRIPTIONS[type]} Paciente selecionado: {patientName}.
          </span>
        </div>

        {type === "SIMPLE_PRESCRIPTION" && (
          <fieldset
            style={{
              border: 0,
              padding: 0,
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)",
              minWidth: 0,
            }}
          >
            <legend className="field-label">Itens da receita</legend>
            {form.items.map((item, index) => (
              <div
                key={`item-${index}`}
                className="soft-panel"
                style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
              >
                <div className="field">
                  <label className="field-label" htmlFor={`doc-emitido-item-${index}-medicamento`}>
                    Medicamento {index + 1}
                  </label>
                  <input
                    id={`doc-emitido-item-${index}-medicamento`}
                    className="field-input"
                    type="text"
                    autoComplete="off"
                    maxLength={limits.medication}
                    value={item.medication}
                    onChange={(event) => updateItem(index, { medication: event.target.value })}
                    disabled={formDisabled}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`doc-emitido-item-${index}-apresentacao`}>
                    Apresentação {index + 1}
                  </label>
                  <input
                    id={`doc-emitido-item-${index}-apresentacao`}
                    className="field-input"
                    type="text"
                    autoComplete="off"
                    maxLength={limits.presentation}
                    value={item.presentation}
                    onChange={(event) => updateItem(index, { presentation: event.target.value })}
                    disabled={formDisabled}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`doc-emitido-item-${index}-posologia`}>
                    Posologia {index + 1}
                  </label>
                  <input
                    id={`doc-emitido-item-${index}-posologia`}
                    className="field-input"
                    type="text"
                    autoComplete="off"
                    maxLength={limits.posology}
                    value={item.posology}
                    onChange={(event) => updateItem(index, { posology: event.target.value })}
                    disabled={formDisabled}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor={`doc-emitido-item-${index}-quantidade`}>
                    Quantidade {index + 1}
                  </label>
                  <input
                    id={`doc-emitido-item-${index}-quantidade`}
                    className="field-input"
                    type="text"
                    autoComplete="off"
                    maxLength={limits.quantity}
                    value={item.quantity}
                    onChange={(event) => updateItem(index, { quantity: event.target.value })}
                    disabled={formDisabled}
                  />
                </div>
                {form.items.length > 1 && (
                  <div className="action-cluster">
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() =>
                        setForm((previous) => ({
                          ...previous,
                          items: previous.items.filter((_, itemIndex) => itemIndex !== index),
                        }))
                      }
                      disabled={formDisabled}
                    >
                      Remover item {index + 1}
                    </button>
                  </div>
                )}
              </div>
            ))}
            <div className="action-cluster">
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  setForm((previous) => ({
                    ...previous,
                    items: [...previous.items, { ...EMPTY_PRESCRIPTION_ITEM }],
                  }))
                }
                disabled={formDisabled || form.items.length >= limits.itemsMax}
              >
                Adicionar item
              </button>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="doc-emitido-orientacoes">
                Orientações ao paciente
              </label>
              <textarea
                id="doc-emitido-orientacoes"
                className="field-textarea"
                rows={3}
                maxLength={limits.guidance}
                value={form.guidance}
                onChange={(event) => update({ guidance: event.target.value })}
                disabled={formDisabled}
              />
              <span className="field-hint">
                Opcional ({form.guidance.length}/{limits.guidance} caracteres).
              </span>
            </div>
          </fieldset>
        )}

        {type === "MEDICAL_CERTIFICATE" && (
          <>
            <div className="field">
              <label className="field-label" htmlFor="doc-emitido-dias">
                Dias de afastamento
              </label>
              <input
                id="doc-emitido-dias"
                className="field-input"
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={3}
                value={form.leaveDays}
                onChange={(event) => update({ leaveDays: event.target.value })}
                disabled={formDisabled}
              />
              <span className="field-hint">
                Opcional. Deixe em branco para atestado de comparecimento ({limits.leaveDaysMax}{" "}
                dias no máximo).
              </span>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="doc-emitido-texto-atestado">
                Texto do atestado
              </label>
              <textarea
                id="doc-emitido-texto-atestado"
                className="field-textarea"
                rows={5}
                maxLength={limits.bodyText}
                value={form.bodyText}
                onChange={(event) => update({ bodyText: event.target.value })}
                disabled={formDisabled}
              />
              <span className="field-hint">
                {form.bodyText.length}/{limits.bodyText} caracteres. O CID não é exibido nesta
                versão.
              </span>
            </div>
          </>
        )}

        {type === "EXAM_REQUEST" && (
          <fieldset
            style={{
              border: 0,
              padding: 0,
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)",
              minWidth: 0,
            }}
          >
            <legend className="field-label">Exames solicitados</legend>
            {form.exams.map((exam, index) => (
              <div className="field" key={`exam-${index}`}>
                <label className="field-label" htmlFor={`doc-emitido-exame-${index}`}>
                  Exame {index + 1}
                </label>
                <input
                  id={`doc-emitido-exame-${index}`}
                  className="field-input"
                  type="text"
                  autoComplete="off"
                  maxLength={limits.exam}
                  value={exam}
                  onChange={(event) => updateExam(index, event.target.value)}
                  disabled={formDisabled}
                />
                {form.exams.length > 1 && (
                  <div className="action-cluster">
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      onClick={() =>
                        setForm((previous) => ({
                          ...previous,
                          exams: previous.exams.filter((_, examIndex) => examIndex !== index),
                        }))
                      }
                      disabled={formDisabled}
                    >
                      Remover exame {index + 1}
                    </button>
                  </div>
                )}
              </div>
            ))}
            <div className="action-cluster">
              <button
                type="button"
                className="button button-secondary"
                onClick={() =>
                  setForm((previous) => ({ ...previous, exams: [...previous.exams, ""] }))
                }
                disabled={formDisabled || form.exams.length >= limits.examsMax}
              >
                Adicionar exame
              </button>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="doc-emitido-indicacao">
                Indicação clínica
              </label>
              <textarea
                id="doc-emitido-indicacao"
                className="field-textarea"
                rows={3}
                maxLength={limits.clinicalIndication}
                value={form.clinicalIndication}
                onChange={(event) => update({ clinicalIndication: event.target.value })}
                disabled={formDisabled}
              />
              <span className="field-hint">
                Opcional ({form.clinicalIndication.length}/{limits.clinicalIndication} caracteres).
              </span>
            </div>
          </fieldset>
        )}

        {type === "CLINICAL_REPORT" && (
          <>
            <div className="field">
              <label className="field-label" htmlFor="doc-emitido-destinatario">
                Destinatário ou encaminhamento
              </label>
              <input
                id="doc-emitido-destinatario"
                className="field-input"
                type="text"
                autoComplete="off"
                maxLength={limits.addressee}
                value={form.addressee}
                onChange={(event) => update({ addressee: event.target.value })}
                disabled={formDisabled}
              />
              <span className="field-hint">
                Opcional, por exemplo “À equipe de psicoterapia” ({limits.addressee} caracteres
                no máximo).
              </span>
            </div>
            <div className="field">
              <label className="field-label" htmlFor="doc-emitido-texto-laudo">
                Texto do laudo ou relatório
              </label>
              <textarea
                id="doc-emitido-texto-laudo"
                className="field-textarea"
                rows={8}
                maxLength={limits.bodyText}
                value={form.bodyText}
                onChange={(event) => update({ bodyText: event.target.value })}
                disabled={formDisabled}
              />
              <span className="field-hint">
                {form.bodyText.length}/{limits.bodyText} caracteres.
              </span>
            </div>
          </>
        )}

        <div className="action-cluster" style={{ flexWrap: "wrap" }}>
          <button
            type="submit"
            className="button"
            disabled={formDisabled}
            aria-busy={busy === "emit"}
          >
            <FilePlus2 className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>{busy === "emit" ? "Emitindo..." : "Emitir documento"}</span>
          </button>
        </div>
      </form>

      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
        <h3 style={{ fontSize: "var(--text-md)" }}>Documentos emitidos para este paciente</h3>
        <p className="muted">
          Somente o tipo e a data ficam visíveis aqui; o conteúdo é aberto sob demanda na rota
          autenticada de impressão e cada acesso é auditado sem texto clínico.
        </p>

        {unavailable ? (
          <div className="context-notice context-notice-danger" role="alert">
            <p>Não foi possível listar os documentos emitidos deste paciente agora.</p>
          </div>
        ) : items.length === 0 ? (
          <div className="soft-panel">
            <p className="muted">
              Nenhum documento emitido para este paciente ainda. Preencha o formulário acima para
              emitir o primeiro.
            </p>
          </div>
        ) : (
          <ul
            aria-label="Documentos emitidos para o paciente"
            style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)",
            }}
          >
            {items.map((item) => {
              const dateLabel = formatDateTimeSp(item.createdAt);
              const isPrinting = busy === item.id;
              const label = typeLabel(item.type);
              return (
                <li
                  key={item.id}
                  className="soft-panel"
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "var(--space-3)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-1)",
                      minWidth: 0,
                      flex: "1 1 220px",
                    }}
                  >
                    <strong style={{ color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
                      {label}
                    </strong>
                    <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
                      Emitido em {dateLabel}
                    </span>
                    <span
                      className="status-badge status-info"
                      style={{ width: "fit-content", maxWidth: "100%" }}
                    >
                      <ShieldCheck className="site-icon-sm" aria-hidden="true" focusable="false" />
                      Assinatura física no papel
                    </span>
                  </div>

                  <button
                    type="button"
                    className="button button-secondary"
                    onClick={() => void printDocument(item.id)}
                    disabled={busy !== null || stepUpFor !== null}
                    aria-busy={isPrinting}
                    aria-label={`Abrir para impressão: ${label} de ${dateLabel}`}
                  >
                    <Printer className="site-icon-sm" aria-hidden="true" focusable="false" />
                    <span>{isPrinting ? "Preparando..." : "Abrir para impressão"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}






