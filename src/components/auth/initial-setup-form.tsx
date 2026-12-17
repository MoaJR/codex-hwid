"use client";

import React, { useState } from "react";
import Link from "next/link";

export function InitialSetupForm({
  usesDedicatedToken,
}: {
  usesDedicatedToken: boolean;
}) {
  const [name, setName] = useState("Dr. Douglas Vaz");
  const [email, setEmail] = useState("admin@drdouglasvaz.com.br");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [setupCode, setSetupCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setErrorMsg(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();
    const trimmedSetupCode = setupCode.trim();

    if (trimmedName.length < 2) {
      setErrorMsg("Informe o nome profissional do titular (mínimo de 2 caracteres).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Informe um e-mail institucional válido.");
      return;
    }
    if (password.length < 12) {
      setErrorMsg("Por segurança, escolha uma senha com pelo menos 12 caracteres.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("A confirmação não coincide com a senha informada.");
      return;
    }
    if (trimmedSetupCode.length < 16) {
      setErrorMsg("Informe a chave de autorização do ambiente (mínimo de 16 caracteres).");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/setup/owner", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: trimmedName,
          email: trimmedEmail,
          password,
          confirmPassword,
          setupCode: trimmedSetupCode,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setErrorMsg(
          data?.message ?? "Não foi possível ativar a conta titular. Verifique os dados informados."
        );
        return;
      }

      setPassword("");
      setConfirmPassword("");
      setSetupCode("");
      setCompleted(true);
    } catch {
      setErrorMsg("Falha de conexão com o servidor. Tente novamente.");
    } finally {
      setLoading(false);
    }
  }

  if (completed) {
    return (
      <div className="form-stack" role="status" aria-live="polite">
        <div className="context-notice context-notice-success">
          <p style={{ fontWeight: 600 }}>
            Conta titular única (Médico e Administrador) ativada com sucesso e catálogo inicial de 4
            serviços clínicos preparado. Esta página foi bloqueada permanentemente.
          </p>
        </div>
        <Link href="/login" className="button" style={{ width: "100%", textAlign: "center" }}>
          Ir para o login e acessar o Painel profissional
        </Link>
      </div>
    );
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      {errorMsg && (
        <div id="setup-form-error" className="context-notice context-notice-danger" role="alert">
          <p className="form-error">{errorMsg}</p>
        </div>
      )}

      <div className="context-notice">
        <strong style={{ color: "var(--brand-deep)" }}>Como autorizar esta ativação única</strong>
        <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
          {usesDedicatedToken ? (
            <>
              Informe a variável <code>INITIAL_SETUP_TOKEN</code> configurada nas variáveis de
              ambiente privadas do projeto na Vercel.
            </>
          ) : (
            <>
              Abra o painel do projeto na Vercel (<strong>Settings → Environment Variables</strong>
              ), copie o valor de <code>BETTER_AUTH_SECRET</code> (ou defina{" "}
              <code>INITIAL_SETUP_TOKEN</code>) e cole abaixo. Assim que a conta for criada, esta
              rota é desativada permanentemente.
            </>
          )}
        </p>
      </div>

      <div className="field">
        <label htmlFor="setup-name" className="field-label">
          Nome profissional do titular
        </label>
        <input
          id="setup-name"
          type="text"
          required
          maxLength={120}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="field-input"
          aria-invalid={errorMsg ? "true" : undefined}
          aria-describedby={errorMsg ? "setup-form-error" : undefined}
          disabled={loading}
        />
      </div>

      <div className="field">
        <label htmlFor="setup-email" className="field-label">
          E-mail de acesso (Médico e Administrador)
        </label>
        <input
          id="setup-email"
          type="email"
          inputMode="email"
          required
          maxLength={180}
          autoComplete="username"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field-input"
          aria-invalid={errorMsg ? "true" : undefined}
          aria-describedby={errorMsg ? "setup-form-error" : undefined}
          disabled={loading}
        />
      </div>

      <div className="field">
        <label htmlFor="setup-password" className="field-label">
          Nova senha forte (mínimo de 12 caracteres)
        </label>
        <input
          id="setup-password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          placeholder="Escolha uma senha privada com 12+ caracteres"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field-input"
          aria-invalid={errorMsg ? "true" : undefined}
          aria-describedby={errorMsg ? "setup-form-error" : undefined}
          disabled={loading}
        />
      </div>

      <div className="field">
        <label htmlFor="setup-confirm-password" className="field-label">
          Confirmar nova senha
        </label>
        <input
          id="setup-confirm-password"
          type="password"
          required
          minLength={12}
          maxLength={128}
          autoComplete="new-password"
          placeholder="Repita a senha escolhida"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          className="field-input"
          aria-invalid={errorMsg ? "true" : undefined}
          aria-describedby={errorMsg ? "setup-form-error" : undefined}
          disabled={loading}
        />
      </div>

      <div className="field">
        <label htmlFor="setup-code" className="field-label">
          Chave de autorização do ambiente (
          {usesDedicatedToken ? "INITIAL_SETUP_TOKEN" : "BETTER_AUTH_SECRET"})
        </label>
        <input
          id="setup-code"
          type="password"
          required
          minLength={16}
          maxLength={256}
          autoComplete="off"
          placeholder="Cole a chave privada configurada na Vercel"
          value={setupCode}
          onChange={(e) => setSetupCode(e.target.value)}
          className="field-input"
          aria-invalid={errorMsg ? "true" : undefined}
          aria-describedby={errorMsg ? "setup-form-error" : undefined}
          disabled={loading}
        />
      </div>

      <button
        type="submit"
        className="button"
        style={{ width: "100%" }}
        disabled={loading}
        aria-busy={loading}
      >
        {loading ? "Ativando conta titular..." : "Ativar conta titular única (Médico e Admin)"}
      </button>
    </form>
  );
}
