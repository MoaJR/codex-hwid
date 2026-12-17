"use client";

import React, { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { getPatientHistoryStatusMeta } from "@/modules/scheduling/outcomes.mjs";
import type { PatientSchedulingViewDto } from "@/modules/scheduling/scheduling-store";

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
}: {
  initialView: PatientSchedulingViewDto;
}) {
  const router = useRouter();
  const view = initialView;

  const [selectedServiceCode, setSelectedServiceCode] = useState(
    view.services[0]?.code ?? ""
  );
  const availableSlots = view.slotsByService[selectedServiceCode] ?? [];
  const [selectedSlotIso, setSelectedSlotIso] = useState("");

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const feedbackAnchorRef = useRef<HTMLDivElement | null>(null);

  const [confirmWithdrawId, setConfirmWithdrawId] = useState<string | null>(null);
  const [confirmCancelApptId, setConfirmCancelApptId] = useState<string | null>(null);

  const activePendingRequest = view.requests.find((r) => r.status === "PENDING") ?? null;
  const effectiveSlot =
    selectedSlotIso && availableSlots.some((s) => s.startsAt === selectedSlotIso)
      ? selectedSlotIso
      : availableSlots[0]?.startsAt ?? "";

  function scrollFeedbackIntoView() {
    window.requestAnimationFrame(() => {
      feedbackAnchorRef.current?.scrollIntoView({ behavior: "auto", block: "nearest" });
    });
  }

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
        scrollFeedbackIntoView();
        if (response.status === 409) {
          router.refresh();
        }
        return;
      }

      setSelectedSlotIso("");
      setSuccessMessage(
        "Solicitação enviada com sucesso. A confirmação final será feita após análise da equipe."
      );
      scrollFeedbackIntoView();
      router.refresh();
    } catch {
      setErrorMessage("Falha de comunicação com o servidor. Tente novamente.");
      scrollFeedbackIntoView();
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
        scrollFeedbackIntoView();
        if (response.status === 409) {
          setConfirmWithdrawId(null);
          router.refresh();
        }
        return;
      }

      setConfirmWithdrawId(null);
      setSuccessMessage("Solicitação retirada. Você já pode escolher outro horário se desejar.");
      scrollFeedbackIntoView();
      router.refresh();
    } catch {
      setErrorMessage("Falha de conexão ao retirar a solicitação.");
      scrollFeedbackIntoView();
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
        scrollFeedbackIntoView();
        if (response.status === 409) {
          setConfirmCancelApptId(null);
          router.refresh();
        }
        return;
      }

      setConfirmCancelApptId(null);
      setSuccessMessage("Seu atendimento foi cancelado com sucesso.");
      scrollFeedbackIntoView();
      router.refresh();
    } catch {
      setErrorMessage("Falha de conexão ao cancelar o atendimento.");
      scrollFeedbackIntoView();
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      <div
        ref={feedbackAnchorRef}
        hidden={!errorMessage && !successMessage}
        style={!errorMessage && !successMessage ? { display: "none" } : undefined}
      >
        {errorMessage && (
          <div className="context-notice context-notice-danger" role="alert">
            <p className="form-error">{errorMessage}</p>
          </div>
        )}

        {successMessage && (
          <div className="context-notice context-notice-success" role="status">
            <p style={{ fontWeight: 600 }}>{successMessage}</p>
          </div>
        )}
      </div>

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
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)", minWidth: 0 }}>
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

      {/* 2. Solicitar horário do catálogo */}
      <section className="panel" aria-labelledby="titulo-solicitar-horario" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div>
          <h2 id="titulo-solicitar-horario" style={{ fontSize: "var(--text-lg)" }}>
            Solicitar novo horário
          </h2>
          <p className="muted">
            Escolha a modalidade desejada e uma opção livre do catálogo.{" "}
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
              solicitação abaixo antes de enviar um novo pedido.
            </p>
          </div>
        ) : view.services.length === 0 ? (
          <p className="muted">O catálogo de serviços não está disponível para solicitação no momento.</p>
        ) : (
          <form className="form-stack" onSubmit={handleSubmitRequest}>
            <div className="field">
              <label htmlFor="portal-servico" className="field-label">
                Tipo de atendimento
              </label>
              <select
                id="portal-servico"
                value={selectedServiceCode}
                onChange={(e) => {
                  setSelectedServiceCode(e.target.value);
                  setSelectedSlotIso("");
                }}
                className="field-select"
                disabled={Boolean(busyKey)}
              >
                {view.services.map((s) => (
                  <option key={s.code} value={s.code}>
                    {s.label} ({s.durationMinutes} min)
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="portal-horario" className="field-label">
                Opções de data e horário disponíveis
              </label>
              {availableSlots.length === 0 ? (
                <div className="context-notice" role="status">
                  <p className="muted">
                    Não há horários livres publicados para este tipo de atendimento nos próximos
                    dias. Tente outra modalidade ou entre em contato com a recepção.
                  </p>
                </div>
              ) : (
                <select
                  id="portal-horario"
                  value={effectiveSlot}
                  onChange={(e) => setSelectedSlotIso(e.target.value)}
                  className="field-select"
                  disabled={Boolean(busyKey)}
                >
                  {availableSlots.map((slot) => (
                    <option key={slot.startsAt} value={slot.startsAt}>
                      {formatDateTimeSp(slot.startsAt, view.timezone)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <button
                type="submit"
                className="button"
                disabled={Boolean(busyKey) || availableSlots.length === 0}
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

      {/* 3. Acompanhamento de solicitações */}
      <section className="panel" aria-labelledby="titulo-minhas-solicitacoes" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <h2 id="titulo-minhas-solicitacoes" style={{ fontSize: "var(--text-lg)" }}>
          Minhas solicitações de horário
        </h2>

        {view.requests.length === 0 ? (
          <p className="muted">Você ainda não enviou solicitações de horário por este portal.</p>
        ) : (
          <div className="editorial-list">
            {view.requests.map((req) => {
              const info = REQUEST_STATUS_INFO[req.status] ?? {
                label: req.status,
                badgeClass: "",
              };

              return (
                <article key={req.id} className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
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
                    </div>

                    {req.status === "PENDING" && confirmWithdrawId !== req.id && (
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={Boolean(busyKey)}
                        onClick={() => setConfirmWithdrawId(req.id)}
                      >
                        Retirar solicitação
                      </button>
                    )}
                  </div>

                  {confirmWithdrawId === req.id && (
                    <div className="panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                      <strong style={{ color: "var(--brand-deep)" }}>
                        Confirmar retirada desta solicitação pendente?
                      </strong>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={Boolean(busyKey)}
                          aria-busy={busyKey === `withdraw-${req.id}`}
                          onClick={() => handleWithdrawRequest(req.id, req.version)}
                        >
                          Confirmar retirada
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          disabled={Boolean(busyKey)}
                          onClick={() => setConfirmWithdrawId(null)}
                        >
                          Manter solicitação
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 4. Histórico recente */}
      {view.recentHistory.length > 0 && (
        <section className="panel" aria-labelledby="titulo-historico-atendimentos" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <h2 id="titulo-historico-atendimentos" style={{ fontSize: "var(--text-lg)" }}>
            Histórico recente
          </h2>
          <div className="editorial-list">
            {view.recentHistory.map((appt) => {
              const historyMeta = getPatientHistoryStatusMeta(appt.status);
              return (
                <div
                  key={appt.id}
                  className="soft-panel"
                  style={{
                    padding: "var(--space-4)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "var(--space-2)",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <strong style={{ color: "var(--brand-deep)" }}>{appt.serviceLabel}</strong>
                    <span className="muted">
                      {formatDateTimeSp(appt.startsAt, appt.timezone)} • {modalityLabel(appt.modality)}
                    </span>
                  </div>
                  <span className={`status-badge ${historyMeta.badgeClass}`.trim()}>
                    <span className="status-badge-dot" aria-hidden="true" />
                    {historyMeta.label}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
