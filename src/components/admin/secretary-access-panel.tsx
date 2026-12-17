"use client";

import React, { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { UserPlus } from "lucide-react";
import type { SecretaryAccountDto } from "@/modules/account/provisioning";
import { DataTable } from "@/components/dashboard/data-table";
import { PanelDialog } from "@/components/dashboard/panel-dialog";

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
  const [searchQuery, setSearchQuery] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [initialPassword, setInitialPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const filteredSecretaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return initialSecretaries;
    return initialSecretaries.filter(
      (s) => s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q)
    );
  }, [initialSecretaries, searchQuery]);

  const columns = useMemo<Array<ColumnDef<SecretaryAccountDto>>>(
    () => [
      {
        accessorKey: "name",
        header: "Profissional",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.name}</span>
            <span className="data-table-cell-sub">Recepção e agenda única</span>
          </div>
        ),
      },
      {
        accessorKey: "email",
        header: "E-mail de login",
        cell: ({ row }) => (
          <span style={{ overflowWrap: "anywhere" }}>{row.original.email}</span>
        ),
      },
      {
        id: "scope",
        header: "Escopo",
        enableSorting: false,
        cell: () => (
          <span className="status-badge status-info">
            <span className="status-badge-dot" aria-hidden="true" />
            Secretaria ativa
          </span>
        ),
      },
      {
        accessorKey: "createdAt",
        header: "Cadastrada em",
        cell: ({ row }) => (
          <span className="muted">{formatDatePtBr(row.original.createdAt)}</span>
        ),
      },
    ],
    []
  );

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (trimmedName.length < 2) {
      setErrorMsg("Informe o nome completo da secretária (mínimo de 2 caracteres).");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMsg("Informe um endereço de e-mail válido.");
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
          name: trimmedName,
          email: trimmedEmail,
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
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
      {successMsg && (
        <div className="context-notice context-notice-success" role="status" aria-live="polite">
          <p style={{ fontWeight: 600 }}>{successMsg}</p>
        </div>
      )}

      <DataTable
        caption="Contas operacionais de secretaria"
        title={`Acesso operacional da secretaria (${initialSecretaries.length})`}
        subtitle="Contas com papel Secretaria operam exclusivamente a fila e as consultas da agenda única, sem acesso ao CMS editorial ou a esta área administrativa."
        headerActions={
          <button
            type="button"
            className="button"
            onClick={() => {
              setErrorMsg(null);
              setSuccessMsg(null);
              setShowForm(true);
            }}
          >
            <UserPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>+ Cadastrar secretaria</span>
          </button>
        }
        data={filteredSecretaries}
        columns={columns}
        getRowId={(row) => row.id}
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchLabel="Buscar secretária por nome ou e-mail"
        searchPlaceholder="Filtrar secretárias por nome ou e-mail..."
        renderMobileCard={(sec) => (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-2)" }}>
              <strong style={{ color: "var(--brand-deep)" }}>{sec.name}</strong>
              <span className="status-badge status-info">
                <span className="status-badge-dot" aria-hidden="true" />
                Secretaria ativa
              </span>
            </div>
            <span className="muted" style={{ overflowWrap: "anywhere" }}>
              {sec.email}
            </span>
            <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
              Desde {formatDatePtBr(sec.createdAt)}
            </span>
          </div>
        )}
        emptyTitle="Nenhuma conta de secretaria encontrada"
        emptyDescription="Cadastre o acesso operacional da recepção para auxiliar na gestão da fila e das consultas."
      />

      <PanelDialog
        open={showForm}
        onClose={() => setShowForm(false)}
        eyebrow="Equipe operacional"
        title="Cadastrar acesso da secretaria"
        description="A conta criada terá acesso restrito à agenda clínica e à própria segurança de conta."
      >
        <form className="form-stack" onSubmit={handleSubmit} noValidate>
          {errorMsg && (
            <div id="sec-form-error" className="context-notice context-notice-danger" role="alert">
              <p className="form-error">{errorMsg}</p>
            </div>
          )}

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
                aria-describedby={errorMsg ? "sec-form-error" : undefined}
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
                aria-describedby={errorMsg ? "sec-form-error" : undefined}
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
              aria-describedby={errorMsg ? "sec-form-error" : undefined}
              disabled={loading}
            />
          </div>

          <div className="action-cluster" style={{ justifyContent: "flex-end" }}>
            <button
              type="button"
              className="button button-secondary"
              onClick={() => setShowForm(false)}
              disabled={loading}
            >
              Cancelar
            </button>
            <button type="submit" className="button" disabled={loading} aria-busy={loading}>
              {loading ? "Criando acesso..." : "Confirmar acesso da secretaria"}
            </button>
          </div>
        </form>
      </PanelDialog>
    </div>
  );
}
