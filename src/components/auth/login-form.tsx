"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setErrorMessage("Informe seu e-mail e sua senha para continuar.");
      return;
    }

    setSubmitting(true);
    setErrorMessage(null);

    try {
      const response = await fetch("/api/auth/sign-in/email", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email: trimmedEmail,
          password,
        }),
      });

      if (response.status === 429) {
        setErrorMessage(
          "Muitas tentativas de acesso em sequência. Aguarde um minuto antes de tentar novamente."
        );
        setSubmitting(false);
        return;
      }

      if (response.status === 503) {
        setErrorMessage("O serviço de autenticação não está habilitado neste ambiente.");
        setSubmitting(false);
        return;
      }

      if (!response.ok) {
        setErrorMessage("Não foi possível autenticar. Verifique o e-mail e a senha informados.");
        setSubmitting(false);
        return;
      }

      router.replace("/painel");
      router.refresh();
    } catch {
      setErrorMessage("Falha de comunicação com o servidor. Tente novamente em instantes.");
      setSubmitting(false);
    }
  }

  return (
    <form className="form-stack" onSubmit={handleSubmit} noValidate>
      {errorMessage && (
        <div
          id="login-form-error"
          className="context-notice context-notice-danger"
          role="alert"
        >
          <p className="form-error">{errorMessage}</p>
        </div>
      )}

      <div className="field">
        <label htmlFor="login-email" className="field-label">
          E-mail cadastrado
        </label>
        <input
          id="login-email"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="field-input"
          aria-invalid={errorMessage ? "true" : undefined}
          aria-describedby={errorMessage ? "login-form-error" : undefined}
          disabled={submitting}
        />
      </div>

      <div className="field">
        <label htmlFor="login-password" className="field-label">
          Senha
        </label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="field-input"
          aria-invalid={errorMessage ? "true" : undefined}
          aria-describedby={errorMessage ? "login-form-error" : undefined}
          disabled={submitting}
        />
      </div>

      <button
        type="submit"
        className="button"
        disabled={submitting}
        aria-busy={submitting}
        style={{ width: "100%" }}
      >
        {submitting ? "Verificando acesso..." : "Entrar na área autenticada"}
      </button>
    </form>
  );
}
