"use client";

import React, { useCallback, useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  formatMinutesLabel,
  localDateTimeToUtc,
  WEEKDAY_LABELS_PT,
} from "@/modules/scheduling/availability.mjs";
import { computeSteppedExceptionBounds } from "@/modules/scheduling/calendar-layout.mjs";
import type {
  StaffExceptionDto,
  StaffRuleDto,
} from "@/modules/scheduling/scheduling-store";
import { DataTable } from "@/components/dashboard/data-table";

function formatDateTimeSp(iso: string, timezone = "America/Sao_Paulo"): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      weekday: "short",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function parseTimeToMinutes(hhmm: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm.trim());
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 24 || mm < 0 || mm >= 60) return null;
  const total = hh * 60 + mm;
  return total <= 1440 ? total : null;
}

export function StaffAvailabilityTab({
  rules,
  exceptions,
  timezone,
  busyKey,
  onAddRule,
  onAddException,
  onUpdateException,
  onRemoveEntry,
  onValidationError,
}: {
  rules: StaffRuleDto[];
  exceptions: StaffExceptionDto[];
  timezone: string;
  busyKey: string | null;
  onAddRule: (payload: { dayOfWeek: number; startMinute: number; endMinute: number }) => Promise<void>;
  onAddException: (payload: {
    kind: "BLOCK" | "EXTRA_OPENING";
    startsAt: string;
    endsAt: string;
  }) => Promise<void>;
  onUpdateException?: (entryId: string, startsAt: string, endsAt: string) => Promise<void>;
  onRemoveEntry: (entryId: string) => Promise<void>;
  onValidationError: (msg: string) => void;
}) {
  const [ruleDayOfWeek, setRuleDayOfWeek] = useState("1");
  const [ruleStartTime, setRuleStartTime] = useState("09:00");
  const [ruleEndTime, setRuleEndTime] = useState("18:00");

  const [exceptionKind, setExceptionKind] = useState<"BLOCK" | "EXTRA_OPENING">("BLOCK");
  const [exceptionDate, setExceptionDate] = useState("");
  const [exceptionStartTime, setExceptionStartTime] = useState("13:00");
  const [exceptionEndTime, setExceptionEndTime] = useState("17:00");

  const adjustExceptionDuration = useCallback(
    async (ex: StaffExceptionDto, deltaMinutes: number) => {
      if (!onUpdateException || busyKey) return;
      const stepped = computeSteppedExceptionBounds({
        startsAtIso: ex.startsAt,
        endsAtIso: ex.endsAt,
        deltaEndMinutes: deltaMinutes,
        minDurationMinutes: 15,
        maxDurationMinutes: 24 * 60,
      });
      if (!stepped.changed) {
        onValidationError("A exceção já atingiu o limite mínimo ou máximo permitido.");
        return;
      }
      await onUpdateException(ex.id, stepped.startsAtIso, stepped.endsAtIso);
    },
    [busyKey, onUpdateException, onValidationError]
  );

  const ruleColumns = useMemo<Array<ColumnDef<StaffRuleDto>>>(
    () => [
      {
        accessorKey: "dayOfWeek",
        header: "Dia da semana",
        cell: ({ row }) => (
          <strong style={{ color: "var(--brand-deep)" }}>
            {WEEKDAY_LABELS_PT[row.original.dayOfWeek] ?? `Dia ${row.original.dayOfWeek}`}
          </strong>
        ),
      },
      {
        accessorKey: "startMinute",
        header: "Janela de atendimento",
        cell: ({ row }) => (
          <span>
            {formatMinutesLabel(row.original.startMinute)} às{" "}
            {formatMinutesLabel(row.original.endMinute)}
          </span>
        ),
      },
      {
        accessorKey: "timezone",
        header: "Fuso",
        cell: ({ row }) => <span className="muted">{row.original.timezone}</span>,
      },
      {
        id: "actions",
        header: "Ação",
        enableSorting: false,
        cell: ({ row }) => (
          <button
            type="button"
            className="button button-danger button-sm"
            disabled={Boolean(busyKey)}
            aria-busy={busyKey === `del-avail-${row.original.id}`}
            onClick={() => void onRemoveEntry(row.original.id)}
          >
            Desativar
          </button>
        ),
      },
    ],
    [busyKey, onRemoveEntry]
  );

  const exceptionColumns = useMemo<Array<ColumnDef<StaffExceptionDto>>>(
    () => [
      {
        accessorKey: "kind",
        header: "Tipo",
        cell: ({ row }) =>
          row.original.kind === "BLOCK" ? (
            <span className="status-badge status-danger">
              <span className="status-badge-dot" aria-hidden="true" />
              Bloqueio
            </span>
          ) : (
            <span className="status-badge status-success">
              <span className="status-badge-dot" aria-hidden="true" />
              Abertura extra
            </span>
          ),
      },
      {
        accessorKey: "startsAt",
        header: "Início",
        cell: ({ row }) => <span>{formatDateTimeSp(row.original.startsAt, timezone)}</span>,
      },
      {
        accessorKey: "endsAt",
        header: "Término",
        cell: ({ row }) => <span>{formatDateTimeSp(row.original.endsAt, timezone)}</span>,
      },
      {
        id: "actions",
        header: "Ação",
        enableSorting: false,
        cell: ({ row }) => {
          const ex = row.original;
          const durMin = Math.round((Date.parse(ex.endsAt) - Date.parse(ex.startsAt)) / 60_000);
          const kindLabel = ex.kind === "BLOCK" ? "bloqueio" : "abertura extra";
          return (
            <div className="action-cluster">
              {onUpdateException && (
                <>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={Boolean(busyKey) || durMin <= 15}
                    aria-busy={busyKey === `upd-avail-${ex.id}`}
                    aria-label={`-30 min (reduzir duração de ${kindLabel})`}
                    onClick={() => void adjustExceptionDuration(ex, -30)}
                  >
                    -30 min
                  </button>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={Boolean(busyKey) || durMin >= 24 * 60}
                    aria-busy={busyKey === `upd-avail-${ex.id}`}
                    aria-label={`+30 min (estender duração de ${kindLabel})`}
                    onClick={() => void adjustExceptionDuration(ex, 30)}
                  >
                    +30 min
                  </button>
                </>
              )}
              <button
                type="button"
                className="button button-secondary button-sm"
                disabled={Boolean(busyKey)}
                aria-busy={busyKey === `del-avail-${ex.id}`}
                onClick={() => void onRemoveEntry(ex.id)}
              >
                Remover
              </button>
            </div>
          );
        },
      },
    ],
    [adjustExceptionDuration, busyKey, onRemoveEntry, onUpdateException, timezone]
  );

  async function submitRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey) return;
    const startMinute = parseTimeToMinutes(ruleStartTime);
    const endMinute = parseTimeToMinutes(ruleEndTime);
    if (startMinute === null || endMinute === null || endMinute <= startMinute) {
      onValidationError("Informe horários inicial e final válidos (ex.: 09:00 até 18:00).");
      return;
    }
    await onAddRule({ dayOfWeek: Number(ruleDayOfWeek), startMinute, endMinute });
  }

  async function submitException(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey) return;
    const startMin = parseTimeToMinutes(exceptionStartTime);
    const endMin = parseTimeToMinutes(exceptionEndTime);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(exceptionDate) ||
      startMin === null ||
      endMin === null ||
      endMin <= startMin
    ) {
      onValidationError("Informe uma data e janela de horário válidas para a exceção.");
      return;
    }
    const startsAtUtc = localDateTimeToUtc(exceptionDate, startMin, timezone);
    const endsAtUtc = localDateTimeToUtc(exceptionDate, endMin, timezone);
    await onAddException({
      kind: exceptionKind,
      startsAt: startsAtUtc.toISOString(),
      endsAt: endsAtUtc.toISOString(),
    });
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div className="workspace-split">
        <div className="workspace-main">
          <DataTable
            caption="Regras semanais de disponibilidade do médico"
            title={`Regras semanais ativas (${rules.length})`}
            subtitle="Horários recorrentes utilizados para calcular janelas disponíveis do catálogo."
            data={rules}
            columns={ruleColumns}
            getRowId={(row) => row.id}
            renderMobileCard={(rule) => (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                  <strong style={{ color: "var(--brand-deep)" }}>
                    {WEEKDAY_LABELS_PT[rule.dayOfWeek] ?? `Dia ${rule.dayOfWeek}`}
                  </strong>
                  <button
                    type="button"
                    className="button button-danger button-sm"
                    disabled={Boolean(busyKey)}
                    onClick={() => void onRemoveEntry(rule.id)}
                  >
                    Desativar
                  </button>
                </div>
                <span className="muted">
                  {formatMinutesLabel(rule.startMinute)} às {formatMinutesLabel(rule.endMinute)} (
                  {rule.timezone})
                </span>
              </div>
            )}
            emptyTitle="Nenhuma regra semanal ativa"
            emptyDescription="Adicione pelo menos um dia e intervalo no formulário ao lado para publicar horários livres."
          />
        </div>

        <div className="workspace-aside">
          <form className="panel form-stack" onSubmit={submitRule}>
            <h2 style={{ fontSize: "var(--text-lg)" }}>Nova regra semanal</h2>
            <div className="field">
              <label htmlFor="regra-dia-semana" className="field-label">
                Dia da semana
              </label>
              <select
                id="regra-dia-semana"
                value={ruleDayOfWeek}
                onChange={(e) => setRuleDayOfWeek(e.target.value)}
                className="field-select"
                disabled={Boolean(busyKey)}
              >
                {WEEKDAY_LABELS_PT.map((label, idx) => (
                  <option key={label} value={String(idx)}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="regra-inicio" className="field-label">
                  Início
                </label>
                <input
                  id="regra-inicio"
                  type="time"
                  value={ruleStartTime}
                  onChange={(e) => setRuleStartTime(e.target.value)}
                  className="field-input"
                  disabled={Boolean(busyKey)}
                />
              </div>
              <div className="field">
                <label htmlFor="regra-fim" className="field-label">
                  Término
                </label>
                <input
                  id="regra-fim"
                  type="time"
                  value={ruleEndTime}
                  onChange={(e) => setRuleEndTime(e.target.value)}
                  className="field-input"
                  disabled={Boolean(busyKey)}
                />
              </div>
            </div>

            <button
              type="submit"
              className="button"
              disabled={Boolean(busyKey)}
              aria-busy={busyKey === "add-rule"}
            >
              {busyKey === "add-rule" ? "Salvando..." : "+ Adicionar regra semanal"}
            </button>
          </form>
        </div>
      </div>

      <div className="workspace-split">
        <div className="workspace-main">
          <DataTable
            caption="Bloqueios e aberturas extras da agenda"
            title={`Bloqueios e aberturas extras (${exceptions.length})`}
            subtitle="Exceções pontuais sobrepõem as regras semanais de disponibilidade."
            data={exceptions}
            columns={exceptionColumns}
            getRowId={(row) => row.id}
            renderMobileCard={(ex) => {
              const durMin = Math.round(
                (Date.parse(ex.endsAt) - Date.parse(ex.startsAt)) / 60_000
              );
              const kindLabel = ex.kind === "BLOCK" ? "bloqueio" : "abertura extra";
              return (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                  <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                    <span
                      className={
                        ex.kind === "BLOCK"
                          ? "status-badge status-danger"
                          : "status-badge status-success"
                      }
                    >
                      <span className="status-badge-dot" aria-hidden="true" />
                      {ex.kind === "BLOCK" ? "Bloqueio" : "Abertura extra"}
                    </span>
                  </div>
                  <span className="muted">
                    {formatDateTimeSp(ex.startsAt, timezone)} até{" "}
                    {formatDateTimeSp(ex.endsAt, timezone)}
                  </span>
                  <div className="action-cluster">
                    {onUpdateException && (
                      <>
                        <button
                          type="button"
                          className="button button-secondary button-sm"
                          disabled={Boolean(busyKey) || durMin <= 15}
                          aria-busy={busyKey === `upd-avail-${ex.id}`}
                          aria-label={`-30 min (reduzir duração de ${kindLabel})`}
                          onClick={() => void adjustExceptionDuration(ex, -30)}
                        >
                          -30 min
                        </button>
                        <button
                          type="button"
                          className="button button-secondary button-sm"
                          disabled={Boolean(busyKey) || durMin >= 24 * 60}
                          aria-busy={busyKey === `upd-avail-${ex.id}`}
                          aria-label={`+30 min (estender duração de ${kindLabel})`}
                          onClick={() => void adjustExceptionDuration(ex, 30)}
                        >
                          +30 min
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      disabled={Boolean(busyKey)}
                      aria-busy={busyKey === `del-avail-${ex.id}`}
                      onClick={() => void onRemoveEntry(ex.id)}
                    >
                      Remover
                    </button>
                  </div>
                </div>
              );
            }}
            emptyTitle="Nenhum bloqueio ou abertura extra ativo"
            emptyDescription="Registre ausências programadas ou turnos extraordinários no formulário ao lado."
          />
        </div>

        <div className="workspace-aside">
          <form className="panel form-stack" onSubmit={submitException}>
            <h2 style={{ fontSize: "var(--text-lg)" }}>Registrar exceção pontual</h2>
            <div className="field">
              <label htmlFor="excecao-tipo" className="field-label">
                Tipo de exceção
              </label>
              <select
                id="excecao-tipo"
                value={exceptionKind}
                onChange={(e) =>
                  setExceptionKind(e.target.value as "BLOCK" | "EXTRA_OPENING")
                }
                className="field-select"
                disabled={Boolean(busyKey)}
              >
                <option value="BLOCK">Bloqueio de agenda (ausência)</option>
                <option value="EXTRA_OPENING">Abertura extra de horários</option>
              </select>
            </div>

            <div className="field">
              <label htmlFor="excecao-data" className="field-label">
                Data
              </label>
              <input
                id="excecao-data"
                type="date"
                required
                value={exceptionDate}
                onChange={(e) => setExceptionDate(e.target.value)}
                className="field-input"
                disabled={Boolean(busyKey)}
              />
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="excecao-inicio" className="field-label">
                  Início
                </label>
                <input
                  id="excecao-inicio"
                  type="time"
                  value={exceptionStartTime}
                  onChange={(e) => setExceptionStartTime(e.target.value)}
                  className="field-input"
                  disabled={Boolean(busyKey)}
                />
              </div>
              <div className="field">
                <label htmlFor="excecao-fim" className="field-label">
                  Término
                </label>
                <input
                  id="excecao-fim"
                  type="time"
                  value={exceptionEndTime}
                  onChange={(e) => setExceptionEndTime(e.target.value)}
                  className="field-input"
                  disabled={Boolean(busyKey)}
                />
              </div>
            </div>

            <button
              type="submit"
              className="button button-secondary"
              disabled={Boolean(busyKey)}
              aria-busy={busyKey === "add-exception"}
            >
              {busyKey === "add-exception" ? "Registrando..." : "+ Salvar exceção"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
