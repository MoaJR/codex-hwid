"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";

/**
 * Cria um prontuário em rascunho (`POST /api/clinical/encounters`) para o paciente
 * selecionado e navega para o editor. O médico é derivado da sessão no servidor.
 */
export function NewEncounterButton({
  patientId,
  patientName,
}: {
  patientId: string;
  patientName: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const res = await fetch("/api/clinical/encounters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ patientId }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; encounter?: { id?: string }; message?: string }
        | null;

      if (res.status === 201 && data?.encounter?.id) {
        router.push(`/painel/prontuarios/${data.encounter.id}`);
        return;
      }

      if (res.status === 429) {
        setError("Muitas operações em sequência. Aguarde um instante e tente novamente.");
        return;
      }
      setError(data?.message ?? "Não foi possível abrir o prontuário agora.");
    } catch {
      setError("Não foi possível abrir o prontuário agora.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
      <button
        type="button"
        className="button"
        onClick={handleCreate}
        disabled={busy}
        aria-busy={busy}
        aria-label={`Novo prontuário para ${patientName}`}
      >
        <FilePlus2 className="site-icon-sm" aria-hidden="true" focusable="false" />
        <span>{busy ? "Abrindo..." : "Novo prontuário"}</span>
      </button>
      {error && (
        <div className="context-notice context-notice-danger" role="alert">
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
