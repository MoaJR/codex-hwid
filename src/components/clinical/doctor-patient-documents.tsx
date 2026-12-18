"use client";

import React, { useMemo, useState } from "react";
import { Download, FileText, ShieldCheck } from "lucide-react";
import { ClinicalStepUpForm } from "@/components/clinical/clinical-step-up-form";

/**
 * Documentos privados do paciente vistos pelo médico responsável (Fase 6C) — seção de
 * `/painel/prontuarios` com paciente selecionado.
 *
 * - Lista apenas metadados (tipo, tamanho, origem e data), nunca UUID nem nome original.
 * - O download usa `GET /api/clinical/documents/[id]/download` com o cookie da sessão;
 *   nenhuma identidade de paciente é enviada pelo cliente.
 * - Sem sessão fresca (Gate G4-A), a rota responde `403 STEP_UP_REQUIRED` e o formulário
 *   de reautenticação retoma o download pendente após a confirmação.
 */

export interface DoctorPatientDocumentItem {
  id: string;
  kind: "EXAM_UPLOAD" | "ISSUED_DOCUMENT";
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

const MIME_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
};

const MIME_EXTENSIONS: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};

function mimeLabel(mimeType: string): string {
  return MIME_LABELS[mimeType] ?? "Arquivo";
}

function extensionLabel(mimeType: string): string {
  return MIME_EXTENSIONS[mimeType] ?? "bin";
}

function kindLabel(kind: DoctorPatientDocumentItem["kind"]): string {
  return kind === "ISSUED_DOCUMENT" ? "Emitido pelo consultório" : "Enviado pelo paciente";
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) {
    return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 0 }).format(
      Math.max(1, Math.round(bytes / 1024))
    )} KB`;
  }
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 1 }).format(
    bytes / (1024 * 1024)
  )} MB`;
}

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

function downloadStampSp(iso: string, mimeType: string): string {
  let stamp = "documento";
  try {
    const date = new Date(iso);
    const day = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(date);
    const time = new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
      timeZone: "America/Sao_Paulo",
    })
      .format(date)
      .replace(":", "");
    stamp = `documento-${day}-${time}`;
  } catch {
    stamp = "documento";
  }
  return `${stamp}.${extensionLabel(mimeType)}`;
}

function downloadErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para baixar o documento.";
  if (status === 403 && code === "STEP_UP_REQUIRED") {
    return "Confirme sua senha atual para baixar documentos clínicos.";
  }
  if (status === 403) return "Operação restrita ao médico responsável.";
  if (status === 404) return "Documento não encontrado.";
  if (status === 429) {
    return "Muitos downloads em sequência. Aguarde um instante e tente novamente.";
  }
  if (status === 503) {
    return "Armazenamento privado indisponível no momento. Tente novamente depois.";
  }
  return "Não foi possível baixar o documento agora. Tente novamente.";
}

export function DoctorPatientDocuments({
  initialItems,
  unavailable = false,
}: {
  initialItems: DoctorPatientDocumentItem[];
  unavailable?: boolean;
}) {
  const [items] = useState<DoctorPatientDocumentItem[]>(initialItems);
  const [busy, setBusy] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [stepUpRequired, setStepUpRequired] = useState(false);
  const [pendingItemId, setPendingItemId] = useState<string | null>(null);

  const orderedItems = useMemo(
    () =>
      [...items].sort((a, b) => {
        const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return Number.isNaN(diff) ? 0 : diff;
      }),
    [items]
  );

  async function handleDownload(item: DoctorPatientDocumentItem) {
    if (busy !== null) return;
    setDownloadError(null);
    setNotice(null);
    setBusy(item.id);
    try {
      const response = await fetch(`/api/clinical/documents/${item.id}/download`, {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as { error?: string } | null;
        if (response.status === 403 && data?.error === "STEP_UP_REQUIRED") {
          setStepUpRequired(true);
          setPendingItemId(item.id);
        }
        setDownloadError(downloadErrorMessage(response.status, data?.error));
        return;
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = downloadStampSp(item.createdAt, item.mimeType);
      anchor.rel = "noopener";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      setStepUpRequired(false);
      setPendingItemId(null);
      setNotice("Download iniciado.");
    } catch {
      setDownloadError("Não foi possível baixar o documento agora. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  function handleStepUpConfirmed() {
    setStepUpRequired(false);
    const pending = orderedItems.find((entry) => entry.id === pendingItemId) ?? null;
    setPendingItemId(null);
    if (pending) {
      void handleDownload(pending);
    }
  }

  return (
    <section
      className="panel"
      aria-labelledby="titulo-documentos-paciente"
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
        <span className="eyebrow">Cofre privado</span>
        <h2 id="titulo-documentos-paciente" style={{ fontSize: "var(--text-lg)" }}>
          Documentos privados do paciente
        </h2>
        <p className="muted">
          Exames e documentos enviados pelo paciente ou emitidos pelo consultório. A lista
          mostra apenas metadados; baixar o arquivo exige confirmação recente da sua senha e
          cada download é auditado sem conteúdo clínico.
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

      {downloadError && (
        <div className="context-notice context-notice-danger" role="alert">
          <p>{downloadError}</p>
        </div>
      )}

      {stepUpRequired && (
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
              Por se tratar de dado sensível de saúde, o download só é liberado após confirmar
              sua senha atual. A confirmação vale por 15 minutos nesta sessão.
            </p>
          </div>
          <ClinicalStepUpForm
            onConfirmed={handleStepUpConfirmed}
            submitLabel="Confirmar e baixar documento"
          />
        </div>
      )}

      {unavailable ? (
        <div className="context-notice context-notice-danger" role="alert">
          <p>Não foi possível listar os documentos deste paciente agora.</p>
        </div>
      ) : orderedItems.length === 0 ? (
        <div
          className="soft-panel"
          style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
        >
          <strong style={{ color: "var(--brand-deep)" }}>
            Nenhum documento privado deste paciente
          </strong>
          <p className="muted">
            Quando o paciente enviar exames pelo portal ou o consultório emitir documentos
            assinados, eles aparecerão aqui.
          </p>
        </div>
      ) : (
        <ul
          aria-label="Documentos privados do paciente selecionado"
          style={{
            listStyle: "none",
            padding: 0,
            margin: 0,
            display: "flex",
            flexDirection: "column",
            gap: "var(--space-3)",
          }}
        >
          {orderedItems.map((item) => {
            const dateLabel = formatDateTimeSp(item.createdAt);
            const isDownloading = busy === item.id;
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
                    alignItems: "flex-start",
                    gap: "var(--space-3)",
                    minWidth: 0,
                    flex: "1 1 220px",
                  }}
                >
                  <span className="icon-chip" aria-hidden="true">
                    <FileText className="site-icon" focusable="false" />
                  </span>
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-1)",
                      minWidth: 0,
                    }}
                  >
                    <strong style={{ color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
                      {mimeLabel(item.mimeType)} · {formatBytes(item.sizeBytes)}
                    </strong>
                    <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
                      {kindLabel(item.kind)} em {dateLabel}
                    </span>
                    <span className="status-badge status-info" style={{ width: "fit-content" }}>
                      <ShieldCheck
                        className="site-icon-sm"
                        aria-hidden="true"
                        focusable="false"
                      />
                      Armazenamento privado
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => void handleDownload(item)}
                  disabled={busy !== null}
                  aria-busy={isDownloading}
                  aria-label={`Baixar documento de ${dateLabel}`}
                >
                  <Download className="site-icon-sm" aria-hidden="true" focusable="false" />
                  <span>{isDownloading ? "Baixando..." : "Baixar"}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
