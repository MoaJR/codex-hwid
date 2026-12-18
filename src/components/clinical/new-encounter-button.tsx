"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { FilePlus2 } from "lucide-react";

/**
 * Cria um prontuário em rascunho (`POST /api/clinical/encounters`) para o paciente
 * selecionado e navega para o editor. O médico é derivado da sessão no servidor.
 *
 * Quando `appointmentId` é informado, o prontuário fica vinculado à consulta da agenda;
 * se a consulta já tiver prontuário, o servidor devolve o existente (idempotente) e a
 * navegação abre o mesmo registro, sem duplicar o vínculo.
 */
export function NewEncounterButton({
  patientId,
  patientName,
  appointmentId,
  label = "Novo prontuário",
}: {
  patientId: string;
  patientName: string;
  appointmentId?: string | null;
  label?: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate() {
    if (busy) return;
    setBusy(true);
    setError(null);

    try {
      const payload: { patientId: string; appointmentId?: string } = { patientId };
      if (appointmentId) payload.appointmentId = appointmentId;

      const res = await fetch("/api/clinical/encounters", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; encounter?: { id?: string }; message?: string }
        | null;

      if ((res.status === 201 || res.status === 200) && data?.encounter?.id) {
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
        aria-label={`${label} para ${patientName}`}
      >
        <FilePlus2 className="site-icon-sm" aria-hidden="true" focusable="false" />
        <span>{busy ? "Abrindo..." : label}</span>
      </button>
      {error && (
        <div className="context-notice context-notice-danger" role="alert">
          <p>{error}</p>
        </div>
      )}
    </div>
  );
}
