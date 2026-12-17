"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import type { SecretaryAccountDto } from "@/modules/account/provisioning";

function formatDatePtBr(iso: string): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export function SecretaryAccessPanel({
  initialSecretaries,
}: {
  initialSecretaries: SecretaryAccountDto[];
}) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg("Informe o nome da secretária (mínimo de 2 caracteres).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg("Informe um e-mail válido para o acesso da secretaria.");
      return;
    }
    if (initialPassword.length < 12) {
      setErrorMsg("A senha inicial da secretaria deve ter pelo menos 12 caracteres.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          initialPassword,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setErrorMsg(data?.message ?? "Não foi possível criar o acesso da secretaria.");
        return;
      }

      setName("");
      setEmail("");
      setInitialPassword("");
      setShowForm(false);
      setSuccessMsg(
        "Conta de secretaria criada com sucesso. A profissional poderá alterar a própria senha em Minha conta e segurança."
      );
      router.refresh();
    } catch {
      setErrorMsg("Falha de conexão com o servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className="panel"
      aria-labelledby="titulo-equipe-secretaria"
      style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--space-3)",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0 }}>
          <h2 id="titulo-equipe-secretaria" style={{ fontSize: "var(--text-lg)" }}>
            Acesso operacional da secretaria ({initialSecretaries.length})
          </h2>
          <p className="muted">
            Contas com papel <strong>Secretaria</strong> operam exclusivamente a fila e as consultas
            da agenda única, sem acesso ao CMS editorial ou a esta área administrativa.
          </p>
        </div>

        <button
          type="button"
          className={showForm ? "button button-secondary" : "button"}
          onClick={() => {
            setErrorMsg(null);
            setSuccessMsg(null);
            setShowForm((prev) => !prev);
          }}
          aria-expanded={showForm}
          aria-controls="form-cadastro-secretaria"
        >
          {showForm ? "Fechar formulário" : "+ Cadastrar secretaria"}
        </button>
      </div>

      {errorMsg && (
        <div id="secretary-form-error" className="context-notice context-notice-danger" role="alert">
          <p className="form-error">{errorMsg}</p>
        </div>
      )}

      {successMsg && (
        <div className="context-notice context-notice-success" role="status" aria-live="polite">
          <p style={{ fontWeight: 600 }}>{successMsg}</p>
        </div>
      )}

      {showForm && (
        <form
          id="form-cadastro-secretaria"
          className="soft-panel form-stack"
          style={{ padding: "var(--space-4)" }}
          onSubmit={handleSubmit}
          noValidate
        >
          <div className="form-grid form-grid-2">
            <div className="field">
              <label htmlFor="sec-name" className="field-label">
                Nome da secretária
              </label>
              <input
                id="sec-name"
                type="text"
                required
                maxLength={120}
                placeholder="Ex.: Ana Paula"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="field-input"
                aria-invalid={errorMsg ? "true" : undefined}
                aria-describedby={errorMsg ? "secretary-form-error" : undefined}
                disabled={loading}
              />
            </div>

            <div className="field">
              <label htmlFor="sec-email" className="field-label">
                E-mail de login
              </label>
              <input
                id="sec-email"
                type="email"
                inputMode="email"
                required
                maxLength={180}
                placeholder="secretaria@drdouglasvaz.com.br"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="field-input"
                aria-invalid={errorMsg ? "true" : undefined}
                aria-describedby={errorMsg ? "secretary-form-error" : undefined}
                disabled={loading}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="sec-password" className="field-label">
              Senha inicial provisória (mínimo de 12 caracteres)
            </label>
            <input
              id="sec-password"
              type="password"
              required
              minLength={12}
              maxLength={128}
              autoComplete="new-password"
              placeholder="Defina uma senha inicial com 12+ caracteres"
              value={initialPassword}
              onChange={(e) => setInitialPassword(e.target.value)}
              className="field-input"
              aria-invalid={errorMsg ? "true" : undefined}
              aria-describedby={errorMsg ? "secretary-form-error" : undefined}
              disabled={loading}
            />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
            <button type="submit" className="button" disabled={loading} aria-busy={loading}>
              {loading ? "Criando acesso..." : "Confirmar acesso da secretaria"}
            </button>
          </div>
        </form>
      )}

      {initialSecretaries.length === 0 ? (
        <p className="muted">Nenhuma conta de secretaria cadastrada até o momento.</p>
      ) : (
        <div className="editorial-list">
          {initialSecretaries.map((sec) => (
            <div
              key={sec.id}
              className="soft-panel"
              style={{
                padding: "var(--space-4)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "var(--space-3)",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0, overflowWrap: "anywhere" }}>
                <strong style={{ color: "var(--brand-deep)" }}>{sec.name}</strong>
                <span className="muted">{sec.email}</span>
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                <span className="status-badge status-info">
                  <span className="status-badge-dot" aria-hidden="true" />
                  Secretaria ativa
                </span>
                <span className="muted">Desde {formatDatePtBr(sec.createdAt)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
