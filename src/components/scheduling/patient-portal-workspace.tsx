"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { ColumnDef } from "@tanstack/react-table";
import { getPatientHistoryStatusMeta } from "@/modules/scheduling/outcomes.mjs";
import type {
  PatientAppointmentDto,
  PatientRequestDto,
  PatientSchedulingViewDto,
} from "@/modules/scheduling/scheduling-store";
import { DataTable } from "@/components/dashboard/data-table";
import { PanelDialog } from "@/components/dashboard/panel-dialog";
import { SlotPicker } from "@/components/scheduling/slot-picker";

function formatDateTimeSp(iso: string, timezone = "America/Sao_Paulo"): string {
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function modalityLabel(modality: "IN_PERSON" | "ONLINE"): string {
  return modality === "ONLINE" ? "Consulta online (telemedicina)" : "Consulta presencial";
}

const REQUEST_STATUS_INFO: Record<
  string,
  { label: string; badgeClass: string }
> = {
  PENDING: { label: "Aguardando confirmação da equipe", badgeClass: "status-warning" },
  APPROVED: { label: "Confirmada pela equipe", badgeClass: "status-success" },
  REJECTED: { label: "Horário indisponível", badgeClass: "status-danger" },
  WITHDRAWN: { label: "Retirada por você", badgeClass: "" },
  EXPIRED: { label: "Prazo encerrado", badgeClass: "" },
};

export function PatientPortalWorkspace({
  initialView,
  initialAction,
}: {
  initialView: PatientSchedulingViewDto;
  initialAction?: string;
}) {
  const router = useRouter();
  const view = initialView;
  const bookingSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (initialAction === "solicitar") {
      bookingSectionRef.current?.scrollIntoView({ behavior: "auto", block: "start" });
    }
  }, [initialAction]);

  const [selectedServiceCode, setSelectedServiceCode] = useState(
    view.services[0]?.code ?? ""
  );
  const availableSlots = view.slotsByService[selectedServiceCode] ?? [];
  const [selectedSlotIso, setSelectedSlotIso] = useState("");

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const errorAlertRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (errorMessage) {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      errorAlertRef.current?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [errorMessage]);

  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);
  const [confirmCancelApptId, setConfirmCancelApptId] = useState<string | null>(null);

  const activePendingRequest = view.requests.find((r) => r.status === "PENDING") ?? null;
  const effectiveSlot =
    selectedSlotIso && availableSlots.some((s) => s.startsAt === selectedSlotIso)
      ? selectedSlotIso
      : availableSlots[0]?.startsAt ?? "";

  async function handleSubmitRequest(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey || !selectedServiceCode || !effectiveSlot) return;

    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyKey("create-req");

    try {
      const response = await fetch("/api/paciente/appointment-requests", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          serviceCode: selectedServiceCode,
          startsAt: effectiveSlot,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setErrorMessage(
          data?.message ?? "Não foi possível registrar sua solicitação de horário."
        );
        return;
      }

      setSelectedSlotIso("");
      setSuccessMessage(
        "Solicitação enviada com sucesso. A confirmação final será feita após análise da equipe."
      );
      router.refresh();
    } catch {
      setErrorMessage("Falha de comunicação com o servidor. Tente novamente.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleWithdrawRequest(requestId: string, version: number) {
    if (busyKey) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyKey(`withdraw-${requestId}`);

    try {
      const response = await fetch(
        `/api/paciente/appointment-requests/${requestId}/withdraw`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version }),
        }
      );

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setErrorMessage(data?.message ?? "Não foi possível retirar a solicitação.");
        return;
      }

      setConfirmWithdrawId(null);
      setSuccessMessage("Solicitação retirada. Você já pode escolher outro horário se desejar.");
      router.refresh();
    } catch {
      setErrorMessage("Falha de conexão ao retirar a solicitação.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCancelOwnAppointment(appointmentId: string, version: number) {
    if (busyKey) return;
    setErrorMessage(null);
    setSuccessMessage(null);
    setBusyKey(`cancel-${appointmentId}`);

    try {
      const response = await fetch(
        `/api/paciente/appointments/${appointmentId}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ version }),
        }
      );

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setErrorMessage(
          data?.message ?? "Não foi possível cancelar este atendimento."
        );
        return;
      }

      setConfirmCancelApptId(null);
      setSuccessMessage("Seu atendimento foi cancelado com sucesso.");
      router.refresh();
    } catch {
      setErrorMessage("Falha de conexão ao cancelar o atendimento.");
    } finally {
      setBusyKey(null);
    }
  }

  const [requestSearch, setRequestSearch] = useState("");
  const [historySearch, setHistorySearch] = useState("");

  const filteredRequests = useMemo(() => {
    const q = requestSearch.trim().toLowerCase();
    if (!q) return view.requests;
    return view.requests.filter((r) =>
      `${r.serviceLabel} ${formatDateTimeSp(r.startsAt, r.timezone)}`
        .toLowerCase()
        .includes(q)
    );
  }, [view.requests, requestSearch]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    if (!q) return view.recentHistory;
    return view.recentHistory.filter((a) =>
      `${a.serviceLabel} ${formatDateTimeSp(a.startsAt, a.timezone)}`
        .toLowerCase()
        .includes(q)
    );
  }, [view.recentHistory, historySearch]);

  const withdrawTarget = useMemo(
    () => view.requests.find((r) => r.id === confirmWithdrawId) ?? null,
    [view.requests, confirmWithdrawId]
  );

  const requestColumns = useMemo<Array<ColumnDef<PatientRequestDto>>>(
    () => [
      {
        accessorKey: "serviceLabel",
        header: "Atendimento",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.serviceLabel}</span>
            <span className="data-table-cell-sub">{modalityLabel(row.original.modality)}</span>
          </div>
        ),
      },
      {
        accessorKey: "startsAt",
        header: "Horário solicitado",
        cell: ({ row }) => (
          <span>{formatDateTimeSp(row.original.startsAt, row.original.timezone)}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Situação",
        cell: ({ row }) => {
          const info = REQUEST_STATUS_INFO[row.original.status] ?? {
            label: row.original.status,
            badgeClass: "",
          };
          return (
            <span className={`status-badge ${info.badgeClass}`.trim()}>
              <span className="status-badge-dot" aria-hidden="true" />
              {info.label}
            </span>
          );
        },
      },
      {
        id: "actions",
        header: "Ações",
        enableSorting: false,
        cell: ({ row }) =>
          row.original.status === "PENDING" ? (
            <button
              type="button"
              className="button button-secondary button-sm"
              disabled={Boolean(busyKey)}
              onClick={() => setConfirmWithdrawId(row.original.id)}
            >
              Retirar solicitação
            </button>
          ) : (
            <span className="muted">—</span>
          ),
      },
    ],
    [busyKey]
  );

  const historyColumns = useMemo<Array<ColumnDef<PatientAppointmentDto>>>(
    () => [
      {
        accessorKey: "serviceLabel",
        header: "Atendimento",
        cell: ({ row }) => (
          <div className="data-table-cell-main">
            <span className="data-table-cell-title">{row.original.serviceLabel}</span>
            <span className="data-table-cell-sub">{modalityLabel(row.original.modality)}</span>
          </div>
        ),
      },
      {
        accessorKey: "startsAt",
        header: "Data e horário",
        cell: ({ row }) => (
          <span>{formatDateTimeSp(row.original.startsAt, row.original.timezone)}</span>
        ),
      },
      {
        accessorKey: "status",
        header: "Situação",
        cell: ({ row }) => {
          const meta = getPatientHistoryStatusMeta(row.original.status);
          return (
            <span className={`status-badge ${meta.badgeClass}`.trim()}>
              <span className="status-badge-dot" aria-hidden="true" />
              {meta.label}
            </span>
          );
        },
      },
    ],
    []
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {errorMessage && (
        <div
          ref={errorAlertRef}
          className="context-notice context-notice-danger"
          role="alert"
        >
          <p className="form-error">{errorMessage}</p>
        </div>
      )}

      {successMessage && (
        <div className="context-notice context-notice-success" role="status">
          <p style={{ fontWeight: 600 }}>{successMessage}</p>
        </div>
      )}

      {/* 1. Próximos atendimentos confirmados */}
      <section className="panel" aria-labelledby="titulo-proximos-atendimentos" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <h2 id="titulo-proximos-atendimentos" style={{ fontSize: "var(--text-lg)" }}>
          Próximos atendimentos confirmados
        </h2>

        {view.upcomingAppointments.length === 0 ? (
          <p className="muted">
            Você não possui atendimentos futuros confirmados no momento.
          </p>
        ) : (
          <div className="editorial-list">
            {view.upcomingAppointments.map((appt) => (
              <article key={appt.id} className="tinted-panel" style={{ padding: "var(--space-5)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                      <span className="status-badge status-success">
                        <span className="status-badge-dot" aria-hidden="true" />
                        Confirmado
                      </span>
                      <span className="eyebrow">{modalityLabel(appt.modality)}</span>
                    </div>
                    <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-md)" }}>
                      {appt.serviceLabel}
                    </strong>
                    <span style={{ color: "var(--color-ink-secondary)" }}>
                      {formatDateTimeSp(appt.startsAt, appt.timezone)} (horário de Brasília)
                    </span>
                  </div>

                  {confirmCancelApptId !== appt.id && (
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={Boolean(busyKey)}
                      onClick={() => setConfirmCancelApptId(appt.id)}
                    >
                      Cancelar atendimento
                    </button>
                  )}
                </div>

                {confirmCancelApptId === appt.id && (
                  <div className="panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                    <strong style={{ color: "var(--brand-deep)" }}>
                      Deseja realmente cancelar este atendimento confirmado?
                    </strong>
                    <p className="muted">
                      Após o cancelamento, o horário será liberado na agenda do consultório.
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={Boolean(busyKey)}
                        aria-busy={busyKey === `cancel-${appt.id}`}
                        onClick={() => handleCancelOwnAppointment(appt.id, appt.version)}
                      >
                        Confirmar cancelamento
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={Boolean(busyKey)}
                        onClick={() => setConfirmCancelApptId(null)}
                      >
                        Manter atendimento
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 2. Solicitar horário do catálogo com SlotPicker Visual */}
      <section
        ref={bookingSectionRef}
        className="panel"
        aria-labelledby="titulo-solicitar-horario"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div>
          <h2 id="titulo-solicitar-horario" style={{ fontSize: "var(--text-lg)" }}>
            Solicitar novo horário
          </h2>
          <p className="muted">
            Escolha a modalidade desejada, o dia e o horário livre do catálogo.{" "}
            <strong>A solicitação não reserva o horário automaticamente:</strong> a confirmação
            ocorre após análise e aprovação da equipe.
          </p>
        </div>

        {activePendingRequest ? (
          <div className="context-notice" role="status">
            <strong style={{ color: "var(--brand-deep)" }}>
              Solicitação em análise pela equipe
            </strong>
            <p className="muted">
              Você já possui um pedido aguardando confirmação para{" "}
              <strong>{formatDateTimeSp(activePendingRequest.startsAt, activePendingRequest.timezone)}</strong>{" "}
              ({activePendingRequest.serviceLabel}). Caso prefira escolher outra data, retire a
              solicitação na tabela abaixo antes de enviar um novo pedido.
            </p>
          </div>
        ) : view.services.length === 0 ? (
          <p className="muted">O catálogo de serviços não está disponível para solicitação no momento.</p>
        ) : (
          <form className="form-stack" onSubmit={handleSubmitRequest}>
            <SlotPicker
              services={view.services}
              selectedServiceCode={selectedServiceCode}
              onSelectService={(code) => {
                setSelectedServiceCode(code);
                setSelectedSlotIso("");
              }}
              slots={availableSlots}
              selectedSlotIso={effectiveSlot}
              onSelectSlot={setSelectedSlotIso}
              timezone={view.timezone}
              disabled={Boolean(busyKey)}
              emptyMessage="Não há horários livres publicados para este tipo de atendimento nos próximos dias. Tente outra modalidade ou entre em contato com a recepção."
            />

            <div>
              <button
                type="submit"
                className="button"
                disabled={Boolean(busyKey) || availableSlots.length === 0 || !effectiveSlot}
                aria-busy={busyKey === "create-req"}
              >
                {busyKey === "create-req"
                  ? "Enviando solicitação..."
                  : "Enviar solicitação de horário"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 3. Acompanhamento de solicitações em DataTable */}
      <DataTable
        caption="Minhas solicitações de horário enviadas ao consultório"
        title="Minhas solicitações de horário"
        subtitle="Acompanhe os pedidos enviados e a decisão da equipe."
        data={filteredRequests}
        columns={requestColumns}
        getRowId={(row) => row.id}
        initialSorting={[{ id: "startsAt", desc: true }]}
        defaultPageSize={25}
        searchValue={requestSearch}
        onSearchChange={setRequestSearch}
        searchLabel="Buscar nas minhas solicitações"
        searchPlaceholder="Filtrar por tipo de atendimento ou data..."
        renderMobileCard={(req) => {
          const info = REQUEST_STATUS_INFO[req.status] ?? {
            label: req.status,
            badgeClass: "",
          };
          return (
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                <span className={`status-badge ${info.badgeClass}`.trim()}>
                  <span className="status-badge-dot" aria-hidden="true" />
                  {info.label}
                </span>
                <span className="eyebrow">{modalityLabel(req.modality)}</span>
              </div>
              <strong style={{ color: "var(--brand-deep)" }}>{req.serviceLabel}</strong>
              <span className="muted">
                Horário solicitado: {formatDateTimeSp(req.startsAt, req.timezone)}
              </span>
              {req.status === "PENDING" && (
                <div>
                  <button
                    type="button"
                    className="button button-secondary button-sm"
                    disabled={Boolean(busyKey)}
                    onClick={() => setConfirmWithdrawId(req.id)}
                  >
                    Retirar solicitação
                  </button>
                </div>
              )}
            </div>
          );
        }}
        emptyTitle="Nenhuma solicitação registrada"
        emptyDescription="Você ainda não enviou solicitações de horário por este portal."
      />

      {/* 4. Histórico recente em DataTable */}
      {view.recentHistory.length > 0 && (
        <DataTable
          caption="Histórico recente dos seus atendimentos"
          title="Histórico recente"
          subtitle="Registro dos seus atendimentos anteriores."
          data={filteredHistory}
          columns={historyColumns}
          getRowId={(row) => row.id}
          initialSorting={[{ id: "startsAt", desc: true }]}
          defaultPageSize={25}
          searchValue={historySearch}
          onSearchChange={setHistorySearch}
          searchLabel="Buscar no histórico de atendimentos"
          searchPlaceholder="Filtrar histórico por atendimento ou data..."
          renderMobileCard={(appt) => {
            const historyMeta = getPatientHistoryStatusMeta(appt.status);
            return (
              <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
                <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                  <strong style={{ color: "var(--brand-deep)" }}>{appt.serviceLabel}</strong>
                  <span className={`status-badge ${historyMeta.badgeClass}`.trim()}>
                    <span className="status-badge-dot" aria-hidden="true" />
                    {historyMeta.label}
                  </span>
                </div>
                <span className="muted">
                  {formatDateTimeSp(appt.startsAt, appt.timezone)} • {modalityLabel(appt.modality)}
                </span>
              </div>
            );
          }}
          emptyTitle="Sem histórico recente"
        />
      )}

      <PanelDialog
        open={Boolean(withdrawTarget)}
        onClose={() => setConfirmWithdrawId(null)}
        eyebrow="Solicitação pendente"
        title="Confirmar retirada desta solicitação?"
        description="Ao retirar a pendência atual, você poderá escolher imediatamente outra data ou modalidade."
        footer={
          withdrawTarget ? (
            <>
              <button
                type="button"
                className="button button-secondary"
                disabled={Boolean(busyKey)}
                onClick={() => setConfirmWithdrawId(null)}
              >
                Manter solicitação
              </button>
              <button
                type="button"
                className="button button-danger"
                disabled={Boolean(busyKey)}
                aria-busy={busyKey === `withdraw-${withdrawTarget.id}`}
                onClick={() => handleWithdrawRequest(withdrawTarget.id, withdrawTarget.version)}
              >
                Confirmar retirada
              </button>
            </>
          ) : undefined
        }
      >
        {withdrawTarget && (
          <div className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "4px" }}>
            <strong style={{ color: "var(--brand-deep)" }}>{withdrawTarget.serviceLabel}</strong>
            <span className="muted">
              {formatDateTimeSp(withdrawTarget.startsAt, withdrawTarget.timezone)}
            </span>
          </div>
        )}
      </PanelDialog>
    </div>
  );
}
