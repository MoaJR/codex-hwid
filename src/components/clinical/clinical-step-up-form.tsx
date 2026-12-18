"use client";

import React, { useId, useState } from "react";
import { useRouter } from "next/navigation";
import { ShieldCheck } from "lucide-react";

/**
 * Reautenticação recente (Gate G4-A) antes de abrir, salvar, finalizar ou adendar
 * prontuário. Confirma a senha atual do médico em `POST /api/clinical/step-up`; a
 * marcação é feita no servidor apenas na sessão atual (janela de 15 minutos).
 */
export function ClinicalStepUpForm({
  onConfirmed,
  submitLabel = "Confirmar senha",
}: {
  onConfirmed?: () => void;
  submitLabel?: string;
}) {
  const router = useRouter();
  const inputId = useId();
  const errorId = useId();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);

    if (password.length === 0) {
      setError("Informe sua senha atual para continuar.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/clinical/step-up", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json().catch(() => null)) as
        | { ok?: boolean; error?: string; message?: string }
        | null;

      if (res.ok && data?.ok) {
        setPassword("");
        if (onConfirmed) {
          onConfirmed();
        } else {
          router.refresh();
        }
        return;
      }

      if (res.status === 429) {
        setError("Muitas tentativas. Aguarde alguns minutos antes de tentar novamente.");
        return;
      }
      if (res.status === 400 || data?.error === "INVALID_CREDENTIALS") {
        setError("Senha atual incorreta.");
        return;
      }
      if (res.status === 403) {
        setError("Operação restrita ao médico responsável.");
        return;
      }
      setError("Não foi possível confirmar a sua senha agora. Tente novamente.");
    } catch {
      setError("Não foi possível confirmar a sua senha agora. Tente novamente.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      <div className="field">
        <label className="field-label" htmlFor={inputId}>
          Senha atual
        </label>
        <input
          id={inputId}
          name="current-password"
          type="password"
          className="field-input"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={error ? "true" : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={busy}
          required
        />
        <span className="field-hint">
          A confirmação vale por 15 minutos nesta sessão e não altera a sua senha.
        </span>
      </div>

      {error && (
        <p id={errorId} className="form-error" role="alert">
          {error}
        </p>
      )}

      <div className="action-cluster">
        <button type="submit" className="button" disabled={busy} aria-busy={busy}>
          <ShieldCheck className="site-icon-sm" aria-hidden="true" focusable="false" />
          <span>{busy ? "Confirmando..." : submitLabel}</span>
        </button>
      </div>
    </form>
  );
}
