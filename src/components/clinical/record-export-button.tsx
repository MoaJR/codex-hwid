"use client";

import React, { useState } from "react";
import { Download } from "lucide-react";
import { ClinicalStepUpForm } from "@/components/clinical/clinical-step-up-form";

/**
 * Cópia integral do prontuário (Fase 6A) — seção de `/painel/prontuarios` com paciente
 * selecionado.
 *
 * - O download usa `GET /api/clinical/patients/[patientId]/export` com o cookie da
 *   sessão; nenhuma identidade de paciente é enviada pelo cliente.
 * - Sem sessão fresca (Gate G4-A), a rota responde `403 STEP_UP_REQUIRED` e o formulário
 *   de reautenticação existente retoma o download pendente após a confirmação.
 * - O arquivo é um HTML autocontido e imprimível; a mensagem de sucesso reforça que a
 *   entrega ao titular é sempre por meio autenticado.
 */

type ExportState = "idle" | "busy" | "stepUp";

function exportErrorMessage(status: number, code?: string): string {
  if (status === 401) {
    return "Sua sessão expirou. Entre novamente para gerar a cópia integral.";
  }
  if (status === 403) return "Operação restrita ao médico responsável.";
  if (status === 404) return "Paciente não encontrado.";
  if (status === 409 && code === "INTEGRITY_MISMATCH") {
    return "Não foi possível confirmar a integridade do prontuário. Nenhum dado foi gerado.";
  }
  if (status === 429) {
    return "Muitas exportações em sequência. Aguarde um instante e tente novamente.";
  }
  if (status === 503) {
    return "Cópia integral indisponível neste momento. Tente novamente depois.";
  }
  return "Não foi possível gerar a cópia integral agora. Tente novamente.";
}

function filenameFromDisposition(header: string | null): string {
  if (!header) return "copia-integral-prontuario.html";
  const match = /filename="?([A-Za-z0-9._-]+)"?/i.exec(header);
  return match?.[1] ?? "copia-integral-prontuario.html";
}

export function RecordExportButton({
  patientId,
  patientName,
}: {
  patientId: string;
  patientName: string;
}) {
  const [state, setState] = useState<ExportState>("idle");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleExport() {
    if (state === "busy") return;
    setError(null);
    setNotice(null);
    setState("busy");

    try {
      const res = await fetch(`/api/clinical/patients/${patientId}/export`, {
        method: "GET",
        cache: "no-store",
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        if (res.status === 403 && data?.error === "STEP_UP_REQUIRED") {
          setState("stepUp");
          return;
        }
        setError(exportErrorMessage(res.status, data?.error));
        setState("idle");
        return;
      }

      const blob = await res.blob();
      const filename = filenameFromDisposition(res.headers.get("content-disposition"));
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = filename;
      link.rel = "noopener";
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      setNotice(
        "Cópia integral gerada. O download foi iniciado; entregue o arquivo ao titular apenas por meio autenticado."
      );
      setState("idle");
    } catch {
      setError("Não foi possível gerar a cópia integral agora. Tente novamente.");
      setState("idle");
    }
  }

  return (
    <section
      className="panel"
      aria-labelledby="titulo-copia-integral-prontuario"
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
        <span className="eyebrow">Portabilidade e cópia integral</span>
        <h2 id="titulo-copia-integral-prontuario" style={{ fontSize: "var(--text-lg)" }}>
          Cópia integral do prontuário
        </h2>
        <p className="muted">
          Reúne o resumo clínico longitudinal, os prontuários do paciente com os respectivos
          adendos e os documentos privados em um único arquivo HTML, que pode ser impresso ou salvo
          em PDF pelo navegador. Imagens entram no próprio arquivo e PDFs ficam disponíveis para
          download offline; arquivos acima do limite de tamanho ou de quantidade permanecem apenas
          com metadados. Gerar a cópia exige confirmação recente da sua senha e cada geração é
          auditada sem texto clínico.
        </p>
      </div>

      <div className="context-notice">
        <p>
          O arquivo contém dados clínicos sensíveis. Entregue a cópia ao titular somente por meio
          autenticado — nunca por link público, e-mail aberto ou aplicativo de mensagens.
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

      {state === "stepUp" && (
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
              Por se tratar de exportação de histórico clínico, a cópia só é gerada após confirmar
              sua senha atual. A confirmação vale por 15 minutos nesta sessão.
            </p>
          </div>
          <ClinicalStepUpForm
            onConfirmed={() => void handleExport()}
            submitLabel="Confirmar e baixar cópia"
          />
        </div>
      )}

      {state !== "stepUp" && (
        <div className="action-cluster">
          <button
            type="button"
            className="button"
            onClick={() => void handleExport()}
            disabled={state === "busy"}
            aria-busy={state === "busy"}
            aria-label={`Baixar cópia integral do prontuário de ${patientName}`}
          >
            <Download className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>{state === "busy" ? "Gerando cópia..." : "Baixar cópia integral (HTML)"}</span>
          </button>
        </div>
      )}
    </section>
  );
}
