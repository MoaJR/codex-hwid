"use client";

import React, { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Download, FileText, ShieldCheck, Upload } from "lucide-react";
import {
  PRIVATE_DOCUMENT_MAX_BYTES,
  PRIVATE_DOCUMENT_MIME_TYPES,
} from "@/modules/clinical/document-files.mjs";

/**
 * Cofre privado do paciente (Fase 6C) — `/painel/documentos`.
 *
 * - Envia arquivos por `POST /api/paciente/documents` (multipart) e baixa por
 *   `GET /api/paciente/documents/[id]/download` usando o cookie da própria sessão.
 * - Nenhuma identidade de paciente é enviada pelo cliente; o servidor deriva o titular.
 * - A lista não exibe UUID nem nome original de arquivo, e o arquivo nunca recebe URL pública.
 */

export interface PatientDocumentItem {
  id: string;
  kind: "EXAM_UPLOAD" | "ISSUED_DOCUMENT";
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

const ACCEPTED_MIME_TYPES = Object.keys(PRIVATE_DOCUMENT_MIME_TYPES);

const MIME_LABELS: Record<string, string> = {
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
};

function mimeLabel(mimeType: string): string {
  return MIME_LABELS[mimeType] ?? "Arquivo";
}

function extensionLabel(mimeType: string): string {
  const entry = (
    PRIVATE_DOCUMENT_MIME_TYPES as Record<string, string | undefined>
  )[mimeType];
  return entry ?? "bin";
}

function kindLabel(kind: PatientDocumentItem["kind"]): string {
  return kind === "ISSUED_DOCUMENT" ? "Emitido pelo consultório" : "Enviado por você";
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

function uploadErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para enviar o documento.";
  if (status === 403) return "Apenas o próprio paciente pode enviar documentos.";
  if (status === 429) return "Muitos envios em sequência. Aguarde um minuto e tente novamente.";
  if (status === 413) return "Arquivo acima do limite de 10 MB. Escolha um arquivo menor.";
  if (status === 415 || code === "UNSUPPORTED_MEDIA_TYPE" || code === "MIME_MISMATCH") {
    return "Formato não aceito. Envie PDF, JPEG ou PNG.";
  }
  if (status === 503) {
    return "Armazenamento privado indisponível no momento. Tente novamente depois.";
  }
  if (code === "EMPTY_FILE") return "O arquivo selecionado está vazio.";
  return "Não foi possível enviar o documento agora. Tente novamente.";
}

function downloadErrorMessage(status: number): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para baixar o documento.";
  if (status === 403) return "Este documento não pertence à sua conta.";
  if (status === 404) return "Documento não encontrado.";
  if (status === 503) {
    return "Armazenamento privado indisponível no momento. Tente novamente depois.";
  }
  return "Não foi possível baixar o documento agora. Tente novamente.";
}

export function PatientDocumentsWorkspace({
  initialItems,
}: {
  initialItems: PatientDocumentItem[];
}) {
  const router = useRouter();
  // IDs estáticos (sem `useId`) para que o HTML da SSR e a hidratação coincidam:
  // a página tem uma única instância do formulário de upload.
  const fileInputId = "documento-arquivo";
  const fileHintId = "documento-arquivo-dica";
  const uploadErrorId = "documento-upload-erro";
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [items, setItems] = useState<PatientDocumentItem[]>(initialItems);
  const [busy, setBusy] = useState<"upload" | string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const orderedItems = useMemo(
    () =>
      [...items].sort((a, b) => {
        const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        return Number.isNaN(diff) ? 0 : diff;
      }),
    [items]
  );

  async function handleUpload(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy !== null) return;
    setUploadError(null);
    setNotice(null);
    setDownloadError(null);

    const input = fileInputRef.current;
    const file = input?.files?.[0] ?? null;

    if (!file) {
      setUploadError("Selecione um arquivo para enviar.");
      input?.focus();
      return;
    }
    if (file.size === 0) {
      setUploadError("O arquivo selecionado está vazio.");
      input?.focus();
      return;
    }
    if (file.size > PRIVATE_DOCUMENT_MAX_BYTES) {
      setUploadError("Arquivo acima do limite de 10 MB. Escolha um arquivo menor.");
      input?.focus();
      return;
    }
    const declaredType = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
    if (
      declaredType.length > 0 &&
      declaredType !== "application/octet-stream" &&
      !ACCEPTED_MIME_TYPES.includes(declaredType)
    ) {
      setUploadError("Formato não aceito. Envie PDF, JPEG ou PNG.");
      input?.focus();
      return;
    }

    setBusy("upload");
    try {
      const body = new FormData();
      body.append("file", file);

      const response = await fetch("/api/paciente/documents", {
        method: "POST",
        body,
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; error?: string; message?: string; document?: PatientDocumentItem }
        | null;

      if (!response.ok || !data?.document) {
        setUploadError(uploadErrorMessage(response.status, data?.error));
        input?.focus();
        return;
      }

      const created = data.document;
      setItems((current) => {
        const withoutDup = current.filter((item) => item.id !== created.id);
        return [created, ...withoutDup];
      });
      if (input) input.value = "";
      setNotice("Documento enviado com segurança. Ele já aparece na sua lista.");
      router.refresh();
    } catch {
      setUploadError("Não foi possível enviar o documento agora. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  async function handleDownload(item: PatientDocumentItem) {
    if (busy !== null) return;
    setDownloadError(null);
    setNotice(null);
    setBusy(item.id);
    try {
      const response = await fetch(`/api/paciente/documents/${item.id}/download`, {
        method: "GET",
        cache: "no-store",
      });

      if (!response.ok) {
        setDownloadError(downloadErrorMessage(response.status));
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
      setNotice("Download iniciado.");
    } catch {
      setDownloadError("Não foi possível baixar o documento agora. Tente novamente.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <section
        className="panel"
        aria-labelledby="titulo-enviar-documento"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
          <span className="eyebrow">Cofre privado</span>
          <h2 id="titulo-enviar-documento" style={{ fontSize: "var(--text-lg)" }}>
            Enviar um documento
          </h2>
          <p className="muted">
            Aceitamos PDF, JPEG e PNG de até 10 MB. O arquivo é guardado em armazenamento
            privado, vinculado apenas à sua conta e entregue somente por download autenticado.
          </p>
        </div>

        <form className="form-stack" onSubmit={handleUpload} noValidate>
          <div className="field">
            <label className="field-label" htmlFor={fileInputId}>
              Arquivo
            </label>
            <input
              ref={fileInputRef}
              id={fileInputId}
              name="file"
              type="file"
              className="field-input"
              accept={ACCEPTED_MIME_TYPES.join(",")}
              aria-describedby={uploadError ? `${fileHintId} ${uploadErrorId}` : fileHintId}
              aria-invalid={uploadError ? true : undefined}
              disabled={busy !== null}
            />
            <span className="field-hint" id={fileHintId}>
              Exames, laudos e documentos pessoais em PDF, JPEG ou PNG, até 10 MB. O nome
              original do arquivo não é armazenado.
            </span>
          </div>

          {uploadError && (
            <div
              className="context-notice context-notice-danger"
              role="alert"
              id={uploadErrorId}
            >
              <p>{uploadError}</p>
            </div>
          )}

          <div className="action-cluster">
            <button
              type="submit"
              className="button"
              disabled={busy !== null}
              aria-busy={busy === "upload"}
            >
              <Upload className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>{busy === "upload" ? "Enviando..." : "Enviar documento"}</span>
            </button>
          </div>
        </form>
      </section>

      <p
        className="muted"
        role="status"
        aria-live="polite"
        style={{ minHeight: "1.25rem", overflowWrap: "anywhere" }}
      >
        {notice ?? ""}
      </p>

      <section
        className="panel"
        aria-labelledby="titulo-lista-documentos"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
          <h2 id="titulo-lista-documentos" style={{ fontSize: "var(--text-lg)" }}>
            Documentos salvos
          </h2>
          <p className="muted">
            Cada download é autenticado e registrado em auditoria sem conteúdo clínico.
          </p>
        </div>

        {downloadError && (
          <div className="context-notice context-notice-danger" role="alert">
            <p>{downloadError}</p>
          </div>
        )}

        {orderedItems.length === 0 ? (
          <div
            className="soft-panel"
            style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
          >
            <strong style={{ color: "var(--brand-deep)" }}>
              Você ainda não enviou documentos
            </strong>
            <p className="muted">
              Use o campo acima para enviar seu primeiro exame ou documento. Ele ficará
              disponível aqui para você baixar quando quiser.
            </p>
          </div>
        ) : (
          <ul
            aria-label="Documentos salvos na sua conta"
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
    </div>
  );
}
