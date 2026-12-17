"use client";

import React, { useState } from "react";

export function AccountSecurityForms() {
  // Password change state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Revoke other sessions state
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);
  const [revokeBusy, setRevokeBusy] = useState(false);
  const [revokeError, setRevokeError] = useState<string | null>(null);
  const [revokeSuccess, setRevokeSuccess] = useState<string | null>(null);

  async function handlePasswordSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;

    setPasswordError(null);
    setPasswordSuccess(null);

    if (!currentPassword) {
      setPasswordError("Informe sua senha atual.");
      return;
    }
    if (newPassword.length < 12) {
      setPasswordError("A nova senha deve ter pelo menos 12 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("A confirmação precisa coincidir exatamente com a nova senha.");
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordError("Escolha uma nova senha diferente da senha em uso.");
      return;
    }

    setPasswordBusy(true);
    try {
      const response = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          currentPassword,
          newPassword,
          confirmPassword,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; revokedSessionsCount?: number; message?: string }
        | null;

      if (!response.ok || !payload?.ok) {
        setPasswordError(
          payload?.message ?? "Não foi possível alterar a senha. Verifique os dados informados."
        );
        setPasswordBusy(false);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const count = payload.revokedSessionsCount ?? 0;
      setPasswordSuccess(
        count > 0
          ? `Senha atualizada com sucesso. Outros ${count} acesso(s) ativo(s) foram encerrados.`
          : "Senha atualizada com sucesso. Sua sessão atual permanece ativa."
      );
    } catch {
      setPasswordError("Falha de conexão ao atualizar a senha. Tente novamente.");
    } finally {
      setPasswordBusy(false);
    }
  }

  async function handleConfirmRevokeOthers() {
    if (revokeBusy) return;
    setRevokeBusy(true);
    setRevokeError(null);
    setRevokeSuccess(null);

    try {
      const response = await fetch("/api/account/sessions/revoke-others", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const payload = (await response.json().catch(() => null)) as
        | { ok?: boolean; revokedCount?: number; message?: string }
        | null;

      if (!response.ok || !payload?.ok) {
        setRevokeError(
          payload?.message ?? "Não foi possível encerrar os outros acessos no momento."
        );
        setRevokeBusy(false);
        return;
      }

      const count = payload.revokedCount ?? 0;
      setConfirmingRevoke(false);
      setRevokeSuccess(
        count > 0
          ? `${count} outro(s) acesso(s) ativo(s) encerrado(s) com segurança. Este navegador permanece conectado.`
          : "Não havia outros acessos ativos além desta sessão."
      );
    } catch {
      setRevokeError("Falha de conexão com o servidor. Tente novamente.");
    } finally {
      setRevokeBusy(false);
    }
  }

  return (
    <div className="cards-grid cards-grid-2">
      {/* Alteração controlada de senha */}
      <section className="panel" aria-labelledby="titulo-troca-senha">
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", marginBottom: "var(--space-5)" }}>
          <h2 id="titulo-troca-senha" style={{ fontSize: "var(--text-lg)" }}>
            Alterar senha de acesso
          </h2>
          <p className="muted">
            Escolha uma senha exclusiva com pelo menos 12 caracteres. Ao confirmar, outros
            dispositivos conectados serão desconectados automaticamente.
          </p>
        </div>

        <form className="form-stack" onSubmit={handlePasswordSubmit} noValidate>
          {passwordError && (
            <div id="erro-troca-senha" className="context-notice context-notice-danger" role="alert">
              <p className="form-error">{passwordError}</p>
            </div>
          )}

          {passwordSuccess && (
            <div className="context-notice context-notice-success" role="status">
              <p style={{ fontWeight: 600 }}>{passwordSuccess}</p>
            </div>
          )}

          <div className="field">
            <label htmlFor="senha-atual" className="field-label">
              Senha atual
            </label>
            <input
              id="senha-atual"
              name="currentPassword"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="field-input"
              aria-invalid={passwordError ? "true" : undefined}
              aria-describedby={passwordError ? "erro-troca-senha" : undefined}
              disabled={passwordBusy}
            />
          </div>

          <div className="field">
            <label htmlFor="nova-senha" className="field-label">
              Nova senha
            </label>
            <input
              id="nova-senha"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="field-input"
              aria-invalid={passwordError ? "true" : undefined}
              aria-describedby={
                passwordError ? "dica-nova-senha erro-troca-senha" : "dica-nova-senha"
              }
              disabled={passwordBusy}
            />
            <span id="dica-nova-senha" className="field-hint">
              Mínimo de 12 caracteres.
            </span>
          </div>

          <div className="field">
            <label htmlFor="confirmar-nova-senha" className="field-label">
              Confirmar nova senha
            </label>
            <input
              id="confirmar-nova-senha"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
              required
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="field-input"
              aria-invalid={passwordError ? "true" : undefined}
              aria-describedby={passwordError ? "erro-troca-senha" : undefined}
              disabled={passwordBusy}
            />
          </div>

            <ul className="password-checklist" aria-label="Requisitos da nova senha">
              <li
                className={
                  newPassword.length >= 12
                    ? "password-check-item password-check-item-ok"
                    : "password-check-item"
                }
              >
                <span aria-hidden="true">{newPassword.length >= 12 ? "✓" : "•"}</span>
                <span>Mínimo de 12 caracteres ({newPassword.length}/12)</span>
              </li>
              <li
                className={
                  newPassword.length > 0 && newPassword !== currentPassword
                    ? "password-check-item password-check-item-ok"
                    : "password-check-item"
                }
              >
                <span aria-hidden="true">
                  {newPassword.length > 0 && newPassword !== currentPassword ? "✓" : "•"}
                </span>
                <span>Diferente da senha atualmente em uso</span>
              </li>
              <li
                className={
                  confirmPassword.length >= 12 && confirmPassword === newPassword
                    ? "password-check-item password-check-item-ok"
                    : "password-check-item"
                }
              >
                <span aria-hidden="true">
                  {confirmPassword.length >= 12 && confirmPassword === newPassword ? "✓" : "•"}
                </span>
                <span>Confirmação idêntica à nova senha</span>
              </li>
            </ul>

            <button
              type="submit"
              className="button"
              disabled={passwordBusy}
              aria-busy={passwordBusy}
            >
              {passwordBusy ? "Atualizando senha..." : "Salvar nova senha"}
            </button>
        </form>
      </section>

      {/* Controle de outras sessões ativas */}
      <section className="panel" aria-labelledby="titulo-sessoes-ativas" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
          <h2 id="titulo-sessoes-ativas" style={{ fontSize: "var(--text-lg)" }}>
            Outros acessos conectados
          </h2>
          <p className="muted">
            Encerre imediatamente eventuais sessões abertas em outros computadores ou celulares,
            preservando o seu acesso atual neste navegador.
          </p>
        </div>

        {revokeError && (
          <div className="context-notice context-notice-danger" role="alert">
            <p className="form-error">{revokeError}</p>
          </div>
        )}

        {revokeSuccess && (
          <div className="context-notice context-notice-success" role="status">
            <p style={{ fontWeight: 600 }}>{revokeSuccess}</p>
          </div>
        )}

        {!confirmingRevoke ? (
          <div style={{ marginTop: "auto" }}>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => {
                setRevokeError(null);
                setRevokeSuccess(null);
                setConfirmingRevoke(true);
              }}
            >
              Encerrar outros acessos ativos
            </button>
          </div>
        ) : (
          <div className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)", marginTop: "auto" }}>
            <strong style={{ color: "var(--brand-deep)" }}>
              Confirmar encerramento dos outros acessos?
            </strong>
            <p className="muted">
              Qualquer outro dispositivo conectado precisará informar e-mail e senha novamente.
            </p>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
              <button
                type="button"
                className="button button-danger"
                onClick={handleConfirmRevokeOthers}
                disabled={revokeBusy}
                aria-busy={revokeBusy}
              >
                {revokeBusy ? "Encerrando..." : "Confirmar encerramento"}
              </button>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => setConfirmingRevoke(false)}
                disabled={revokeBusy}
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
