"use client";

import React, { useState } from "react";
import { HeartHandshake, Plus, ShieldCheck } from "lucide-react";

/**
 * Contatos de apoio do paciente (Fase 6A) — `/painel/contatos-apoio`.
 * Registra por `POST /api/paciente/support-contacts` só com aceite explícito do
 * consentimento vigente e revoga por `POST .../[id]/revoke` com versão otimista.
 * Nenhuma identidade de paciente vem do cliente; IDs são estáticos (sem `useId`).
 */

export interface SupportContactItem {
  id: string;
  contact: { name: string; relationship: string; phone: string };
  consentVersion: string;
  consentGrantedAt: string;
  revokedAt: string | null;
  version: number;
  createdAt: string;
}

function formatDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "data indisponível";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(date);
  } catch {
    return "data indisponível";
  }
}

function createErrorMessage(status: number, code?: string): string {
  if (status === 401) return "Sua sessão expirou. Entre novamente para gerenciar seus contatos.";
  if (code === "CONSENT_REQUIRED") return "Marque o aceite do texto de consentimento para registrar o contato.";
  if (code === "CONSENT_VERSION_MISMATCH") {
    return "O texto de consentimento foi atualizado. Recarregue a página e leia novamente antes de registrar.";
  }
  if (code === "MAX_ACTIVE") {
    return "Você já tem o número máximo de contatos de apoio ativos. Revogue um contato para adicionar outro.";
  }
  if (status === 429) return "Muitas alterações em sequência. Aguarde um minuto e tente novamente.";
  if (status === 503) return "Registro de contatos indisponível neste momento. Tente novamente depois.";
  if (status === 400) return "Confira nome, relação e telefone antes de enviar.";
  if (status === 409) return "Não foi possível confirmar os dados agora. Recarregue a página e tente novamente.";
  return "Não foi possível concluir a ação agora. Tente novamente.";
}

export function PatientSupportContactsWorkspace({
  initialItems,
  consentText,
  consentVersion,
  maxActive,
}: {
  initialItems: SupportContactItem[];
  consentText: string;
  consentVersion: string;
  maxActive: number;
}) {
  const [items, setItems] = useState<SupportContactItem[]>(initialItems);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const activeItems = items.filter((item) => item.revokedAt === null);
  const revokedItems = items.filter((item) => item.revokedAt !== null);
  const atLimit = activeItems.length >= maxActive;

  async function handleCreate(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    setNotice(null);

    if (!consent) {
      setError(createErrorMessage(400, "CONSENT_REQUIRED"));
      return;
    }
    if (name.trim().length < 2 || phone.trim().length === 0) {
      setError("Informe ao menos o nome e o telefone do contato de apoio.");
      return;
    }

    setBusy(true);
    try {
      const res = await fetch("/api/paciente/support-contacts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({
          content: { name: name.trim(), relationship: relationship.trim(), phone: phone.trim() },
          consentAccepted: true,
          consentVersion,
        }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(createErrorMessage(res.status, data?.error));
        setBusy(false);
        return;
      }

      const data = (await res.json()) as { contact: SupportContactItem };
      setItems((current) => [...current, data.contact]);
      setName("");
      setRelationship("");
      setPhone("");
      setConsent(false);
      setNotice("Contato de apoio registrado com o seu consentimento.");
    } catch {
      setError("Não foi possível registrar o contato de apoio agora. Tente novamente.");
    }
    setBusy(false);
  }

  async function handleRevoke(item: SupportContactItem) {
    if (revokingId) return;
    setError(null);
    setNotice(null);
    setRevokingId(item.id);
    try {
      const res = await fetch(`/api/paciente/support-contacts/${item.id}/revoke`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        body: JSON.stringify({ version: item.version }),
      });

      if (!res.ok) {
        const data = (await res.json().catch(() => null)) as { error?: string } | null;
        setError(createErrorMessage(res.status, data?.error));
        setRevokingId(null);
        return;
      }

      const data = (await res.json()) as {
        contact: { id: string; revokedAt: string; version: number };
      };
      setItems((current) =>
        current.map((entry) =>
          entry.id === data.contact.id
            ? { ...entry, revokedAt: data.contact.revokedAt, version: data.contact.version }
            : entry
        )
      );
      setConfirmingId(null);
      setNotice("Consentimento revogado. O contato deixa de aparecer para o médico.");
    } catch {
      setError("Não foi possível revogar o contato agora. Tente novamente.");
    }
    setRevokingId(null);
  }

  return (
    <>
      <section
        className="panel"
        aria-labelledby="titulo-adicionar-contato-apoio"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
          <span className="eyebrow">Rede de apoio</span>
          <h2 id="titulo-adicionar-contato-apoio" style={{ fontSize: "var(--text-lg)" }}>
            Adicionar contato de apoio
          </h2>
          <p className="muted">
            Nome, relação e telefone ficam cifrados no banco. Eles aparecem para você e para o
            Dr. Douglas Vaz apenas quando o resumo clínico ou a cópia integral do prontuário são
            abertos, e deixam de aparecer quando você revoga o consentimento.
          </p>
        </div>

        {atLimit && (
          <div className="context-notice">
            <p>{`Você já tem ${maxActive} contatos ativos. Revogue um contato para registrar outro.`}</p>
          </div>
        )}

        <form className="form-stack" onSubmit={handleCreate} noValidate>
          <div className="field">
            <label className="field-label" htmlFor="contato-nome">
              Nome do contato
            </label>
            <input
              id="contato-nome"
              className="field-input"
              type="text"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              autoComplete="off"
              required
              aria-describedby="contato-nome-dica"
            />
            <span className="field-hint" id="contato-nome-dica">
              Como você quer que o médico se refira a essa pessoa.
            </span>
          </div>

          <div className="field">
            <label className="field-label" htmlFor="contato-relacao">
              Relação (opcional)
            </label>
            <input
              id="contato-relacao"
              className="field-input"
              type="text"
              value={relationship}
              onChange={(event) => setRelationship(event.target.value)}
              maxLength={60}
              autoComplete="off"
              placeholder="Ex.: cônjuge, mãe, amigo"
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor="contato-telefone">
              Telefone
            </label>
            <input
              id="contato-telefone"
              className="field-input"
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              maxLength={24}
              autoComplete="off"
              required
              aria-describedby="contato-telefone-dica"
            />
            <span className="field-hint" id="contato-telefone-dica">
              Somente números, espaços, parênteses, hífen, ponto e o sinal +.
            </span>
          </div>

          <div className="field">
            <label htmlFor="contato-consentimento" className="field-label">
              Consentimento
            </label>
            <span style={{ display: "flex", gap: "var(--space-2)", alignItems: "flex-start" }}>
              <input
                id="contato-consentimento"
                type="checkbox"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
                style={{ marginTop: "0.25rem", width: "1.15rem", height: "1.15rem" }}
              />
              <span className="muted">{consentText}</span>
            </span>
          </div>

          {error && (
            <div className="context-notice context-notice-danger" role="alert">
              <p>{error}</p>
            </div>
          )}

          <div className="action-cluster">
            <button type="submit" className="button" disabled={busy || atLimit} aria-busy={busy}>
              <Plus className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>{busy ? "Registrando..." : "Registrar contato de apoio"}</span>
            </button>
          </div>
        </form>
      </section>

      <section
        className="panel"
        aria-labelledby="titulo-contatos-registrados"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
          <span className="eyebrow">Consentimento</span>
          <h2 id="titulo-contatos-registrados" style={{ fontSize: "var(--text-lg)" }}>
            Contatos registrados
          </h2>
          <p className="muted">
            Contatos ativos aparecem no resumo clínico e na cópia integral do prontuário. Contatos
            com consentimento revogado ficam apenas no seu histórico e não são exibidos ao médico.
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

        {activeItems.length === 0 && revokedItems.length === 0 ? (
          <p className="muted">Você ainda não registrou contatos de apoio.</p>
        ) : (
          <ul
            style={{
              listStyle: "none",
              padding: 0,
              margin: 0,
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-3)",
            }}
          >
            {[...activeItems, ...revokedItems].map((item) => (
              <li
                key={item.id}
                className="soft-panel"
                style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
              >
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "var(--space-2)",
                    alignItems: "center",
                  }}
                >
                  <span className="icon-chip" aria-hidden="true">
                    <HeartHandshake className="site-icon" focusable="false" />
                  </span>
                  <strong>{item.contact.name}</strong>
                  {item.contact.relationship ? (
                    <span className="muted">{item.contact.relationship}</span>
                  ) : null}
                  <span
                    className={item.revokedAt ? "status-badge" : "status-badge status-success"}
                    style={{ width: "fit-content" }}
                  >
                    {item.revokedAt ? "Consentimento revogado" : "Ativo"}
                  </span>
                </div>
                <span className="muted">{item.contact.phone}</span>
                <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
                  {item.revokedAt
                    ? `Revogado em ${formatDateTime(item.revokedAt)}`
                    : `Consentimento registrado em ${formatDateTime(item.consentGrantedAt)}`}
                </span>

                {item.revokedAt === null &&
                  (confirmingId === item.id ? (
                    <div className="action-cluster">
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => void handleRevoke(item)}
                        disabled={revokingId === item.id}
                        aria-busy={revokingId === item.id}
                      >
                        <ShieldCheck className="site-icon-sm" aria-hidden="true" focusable="false" />
                        <span>
                          {revokingId === item.id ? "Revogando..." : "Confirmar revogação"}
                        </span>
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => setConfirmingId(null)}
                        disabled={revokingId === item.id}
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <div className="action-cluster">
                      <button
                        type="button"
                        className="button button-secondary"
                        onClick={() => setConfirmingId(item.id)}
                        aria-label={`Revogar consentimento de ${item.contact.name}`}
                      >
                        <ShieldCheck className="site-icon-sm" aria-hidden="true" focusable="false" />
                        <span>Revogar consentimento</span>
                      </button>
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
