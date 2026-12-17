"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  formatMinutesLabel,
  localDateTimeToUtc,
  WEEKDAY_LABELS_PT,
} from "@/modules/scheduling/availability.mjs";
import {
  canRecordAppointmentOutcome,
  getStaffAppointmentStatusMeta,
} from "@/modules/scheduling/outcomes.mjs";
import type { StaffSchedulingWorkspaceDto } from "@/modules/scheduling/scheduling-store";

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

function modalityLabel(modality: "IN_PERSON" | "ONLINE"): string {
  return modality === "ONLINE" ? "Telemedicina (online)" : "Presencial";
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

export function StaffAgendaWorkspace({
  initialWorkspace,
  canManageAvailability = true,
}: {
  initialWorkspace: StaffSchedulingWorkspaceDto;
  canManageAvailability?: boolean;
}) {
  const router = useRouter();
  const ws = initialWorkspace;

  const [nowMs, setNowMs] = useState<number>(() => Date.parse(ws.serverNow));

  useEffect(() => {
    setNowMs(Date.parse(ws.serverNow));
  }, [ws.serverNow]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30_000);
    return () => window.clearInterval(interval);
  }, []);

  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [feedbackSuccess, setFeedbackSuccess] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const feedbackRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (feedbackError) {
      const reduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      feedbackRef.current?.scrollIntoView({
        behavior: reduced ? "auto" : "smooth",
        block: "nearest",
      });
    }
  }, [feedbackError]);

  // Create appointment form state
  const [selectedPatientId, setSelectedPatientId] = useState(ws.patients[0]?.id ?? "");
  const [selectedServiceCode, setSelectedServiceCode] = useState(ws.services[0]?.code ?? "");
  const availableSlotsForCreate = ws.slotsByService[selectedServiceCode] ?? [];
  const [selectedSlotIso, setSelectedSlotIso] = useState("");

  // Reschedule, cancel & outcome inline confirmation state
  const [reschedulingId, setReschedulingId] = useState<string | null>(null);
  const [rescheduleSlotIso, setRescheduleSlotIso] = useState("");
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [confirmOutcome, setConfirmOutcome] = useState<{
    id: string;
    status: "COMPLETED" | "NO_SHOW";
  } | null>(null);

  // Request decision confirmation state
  const [confirmRejectReqId, setConfirmRejectReqId] = useState<string | null>(null);

  // Weekly availability rule form state
  const [ruleDayOfWeek, setRuleDayOfWeek] = useState("1");
  const [ruleStartTime, setRuleStartTime] = useState("09:00");
  const [ruleEndTime, setRuleEndTime] = useState("18:00");

  // Exception form state
  const [exceptionKind, setExceptionKind] = useState<"BLOCK" | "EXTRA_OPENING">("BLOCK");
  const [exceptionDate, setExceptionDate] = useState("");
  const [exceptionStartTime, setExceptionStartTime] = useState("13:00");
  const [exceptionEndTime, setExceptionEndTime] = useState("17:00");

  // Patient provisioning form state
  const [showPatientForm, setShowPatientForm] = useState(false);
  const [newPatientName, setNewPatientName] = useState("");
  const [newPatientEmail, setNewPatientEmail] = useState("");
  const [newPatientPassword, setNewPatientPassword] = useState("");
  const [patientFormError, setPatientFormError] = useState<string | null>(null);

  // Appointment list filter state
  const [filterStatus, setFilterStatus] = useState<
    "ALL" | "CONFIRMED" | "COMPLETED" | "NO_SHOW" | "CANCELLED"
  >("ALL");
  const [filterModality, setFilterModality] = useState<"ALL" | "IN_PERSON" | "ONLINE">("ALL");
  const [filterQuery, setFilterQuery] = useState("");

  const effectivePatientId =
    selectedPatientId && ws.patients.some((p) => p.id === selectedPatientId)
      ? selectedPatientId
      : ws.patients[0]?.id ?? "";

  const effectiveCreateSlot =
    selectedSlotIso && availableSlotsForCreate.some((s) => s.startsAt === selectedSlotIso)
      ? selectedSlotIso
      : availableSlotsForCreate[0]?.startsAt ?? "";

  function clearFeedback() {
    setFeedbackError(null);
    setFeedbackSuccess(null);
    setPatientFormError(null);
  }

  async function handleCreateAppointment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey) return;
    clearFeedback();

    if (!effectivePatientId || !selectedServiceCode || !effectiveCreateSlot) {
      setFeedbackError(
        "Selecione um paciente, um serviço e um horário disponível para agendar."
      );
      return;
    }

    setBusyKey("create-appt");
    try {
      const response = await fetch("/api/medico/appointments", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": crypto.randomUUID(),
        },
        body: JSON.stringify({
          patientId: effectivePatientId,
          serviceCode: selectedServiceCode,
          startsAt: effectiveCreateSlot,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(
          data?.message ?? "Não foi possível confirmar o agendamento."
        );
        return;
      }

      setSelectedSlotIso("");
      setFeedbackSuccess("Consulta agendada e confirmada com sucesso.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao registrar a consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleReschedule(appointmentId: string, version: number) {
    if (busyKey || !rescheduleSlotIso) return;
    clearFeedback();
    setBusyKey(`resched-${appointmentId}`);

    try {
      const response = await fetch(`/api/medico/appointments/${appointmentId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          startsAt: rescheduleSlotIso,
          version,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(
          data?.message ?? "Não foi possível reagendar a consulta."
        );
        return;
      }

      setReschedulingId(null);
      setRescheduleSlotIso("");
      setFeedbackSuccess("Consulta reagendada com sucesso.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao reagendar a consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCancelAppointment(appointmentId: string) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey(`cancel-${appointmentId}`);

    try {
      const response = await fetch(`/api/medico/appointments/${appointmentId}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível cancelar a consulta.");
        return;
      }

      setConfirmCancelId(null);
      setFeedbackSuccess("Consulta cancelada e horário liberado na agenda.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao cancelar a consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRecordOutcome(
    appointmentId: string,
    status: "COMPLETED" | "NO_SHOW",
    version: number
  ) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey(`outcome-${appointmentId}`);

    try {
      const response = await fetch(`/api/medico/appointments/${appointmentId}/outcome`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status, version }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(
          data?.message ?? "Não foi possível registrar o desfecho da consulta."
        );
        return;
      }

      setConfirmOutcome(null);
      setFeedbackSuccess(
        status === "COMPLETED"
          ? "Consulta marcada como concluída."
          : "Ausência do paciente registrada."
      );
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao registrar o desfecho da consulta.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRequestDecision(
    requestId: string,
    version: number,
    decision: "approve" | "reject"
  ) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey(`req-${decision}-${requestId}`);

    try {
      const response = await fetch(
        `/api/medico/appointment-requests/${requestId}/${decision}`,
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
        setFeedbackError(
          data?.message ?? "Não foi possível registrar a decisão da solicitação."
        );
        return;
      }

      setConfirmRejectReqId(null);
      setFeedbackSuccess(
        decision === "approve"
          ? "Solicitação aprovada e consulta confirmada na agenda."
          : "Solicitação recusada com registro preservado."
      );
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao processar a solicitação.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey) return;
    clearFeedback();

    const startMinute = parseTimeToMinutes(ruleStartTime);
    const endMinute = parseTimeToMinutes(ruleEndTime);
    if (startMinute === null || endMinute === null || endMinute <= startMinute) {
      setFeedbackError("Informe horários inicial e final válidos (ex.: 09:00 até 18:00).");
      return;
    }

    setBusyKey("add-rule");
    try {
      const response = await fetch("/api/medico/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "RULE",
          dayOfWeek: Number(ruleDayOfWeek),
          startMinute,
          endMinute,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível adicionar a regra semanal.");
        return;
      }

      setFeedbackSuccess("Regra semanal de disponibilidade adicionada.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao salvar regra semanal.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleAddException(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey) return;
    clearFeedback();

    const startMin = parseTimeToMinutes(exceptionStartTime);
    const endMin = parseTimeToMinutes(exceptionEndTime);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(exceptionDate) || startMin === null || endMin === null || endMin <= startMin) {
      setFeedbackError("Informe uma data e janela de horário válidas para a exceção.");
      return;
    }

    const startsAtUtc = localDateTimeToUtc(exceptionDate, startMin, ws.timezone);
    const endsAtUtc = localDateTimeToUtc(exceptionDate, endMin, ws.timezone);

    setBusyKey("add-exception");
    try {
      const response = await fetch("/api/medico/availability", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "EXCEPTION",
          kind: exceptionKind,
          startsAt: startsAtUtc.toISOString(),
          endsAt: endsAtUtc.toISOString(),
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(data?.message ?? "Não foi possível salvar a exceção de agenda.");
        return;
      }

      setFeedbackSuccess(
        exceptionKind === "BLOCK"
          ? "Bloqueio de agenda registrado com sucesso."
          : "Abertura extra registrada com sucesso."
      );
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao salvar exceção.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleRemoveAvailability(entryId: string) {
    if (busyKey) return;
    clearFeedback();
    setBusyKey(`del-avail-${entryId}`);

    try {
      const response = await fetch(`/api/medico/availability/${entryId}`, {
        method: "DELETE",
      });
      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string }
        | null;

      if (!response.ok || !data?.ok) {
        setFeedbackError(
          data?.message ?? "Não foi possível remover o item de disponibilidade."
        );
        return;
      }

      setFeedbackSuccess("Disponibilidade atualizada com sucesso.");
      router.refresh();
    } catch {
      setFeedbackError("Falha de conexão ao remover item de disponibilidade.");
    } finally {
      setBusyKey(null);
    }
  }

  async function handleProvisionPatient(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busyKey) return;
    clearFeedback();

    const normalizedName = newPatientName.trim();
    const normalizedEmail = newPatientEmail.trim();

    if (normalizedName.length < 2) {
      setPatientFormError("Informe o nome completo do paciente.");
      return;
    }

    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setPatientFormError("Informe um e-mail válido para o acesso do paciente.");
      return;
    }

    if (newPatientPassword.length < 12) {
      setPatientFormError("A senha inicial do paciente deve ter pelo menos 12 caracteres.");
      return;
    }

    setBusyKey("create-patient");
    try {
      const response = await fetch("/api/medico/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: normalizedName,
          email: normalizedEmail,
          initialPassword: newPatientPassword,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; patient?: { id: string; name: string } }
        | null;

      if (!response.ok || !data?.ok || !data.patient) {
        setPatientFormError(data?.message ?? "Não foi possível cadastrar o acesso do paciente.");
        return;
      }

      setSelectedPatientId(data.patient.id);
      setNewPatientName("");
      setNewPatientEmail("");
      setNewPatientPassword("");
      setPatientFormError(null);
      setShowPatientForm(false);
      setFeedbackSuccess(
        `Paciente ${data.patient.name} cadastrado com acesso ao Portal do paciente.`
      );
      router.refresh();
    } catch {
      setPatientFormError("Falha de conexão ao cadastrar paciente.");
    } finally {
      setBusyKey(null);
    }
  }

  const confirmedAppointments = ws.appointments.filter((a) => a.status === "CONFIRMED");
  const completedAppointments = ws.appointments.filter((a) => a.status === "COMPLETED");
  const noShowAppointments = ws.appointments.filter((a) => a.status === "NO_SHOW");
  const cancelledAppointments = ws.appointments.filter((a) => a.status === "CANCELLED");

  const normalizedFilterQuery = filterQuery
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  const filteredAppointments = ws.appointments.filter((appt) => {
    if (filterStatus !== "ALL" && appt.status !== filterStatus) return false;
    if (filterModality !== "ALL" && appt.modality !== filterModality) return false;
    if (normalizedFilterQuery) {
      const haystack = `${appt.patientName} ${appt.serviceLabel}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
      if (!haystack.includes(normalizedFilterQuery)) return false;
    }
    return true;
  });

  const hasActiveFilters =
    filterStatus !== "ALL" ||
    filterModality !== "ALL" ||
    filterQuery.trim().length > 0;

  function resetAppointmentFilters() {
    setFilterStatus("ALL");
    setFilterModality("ALL");
    setFilterQuery("");
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-6)" }}>
      {feedbackError && (
        <div
          ref={feedbackRef}
          className="context-notice context-notice-danger"
          role="alert"
        >
          <p className="form-error">{feedbackError}</p>
        </div>
      )}

      {feedbackSuccess && (
        <div className="context-notice context-notice-success" role="status">
          <p style={{ fontWeight: 600 }}>{feedbackSuccess}</p>
        </div>
      )}

      {/* 1. Fila "Aguardando confirmação" (Fase 5B) */}
      <section className="panel" aria-labelledby="titulo-fila-solicitacoes" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
          <div>
            <h2 id="titulo-fila-solicitacoes" style={{ fontSize: "var(--text-lg)" }}>
              Aguardando confirmação da equipe
            </h2>
            <p className="muted">
              Solicitações enviadas pelo Portal do paciente. O horário só é reservado após aprovação.
            </p>
          </div>
          <span className={`status-badge ${ws.pendingRequests.length > 0 ? "status-warning" : ""}`}>
            <span className="status-badge-dot" aria-hidden="true" />
            {ws.pendingRequests.length} pendente(s)
          </span>
        </div>

        {ws.pendingRequests.length === 0 ? (
          <p className="muted">Não há solicitações pendentes de pacientes no momento.</p>
        ) : (
          <div className="editorial-list">
            {ws.pendingRequests.map((req) => (
              <article key={req.id} className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
                    <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                      <span className="status-badge status-warning">
                        <span className="status-badge-dot" aria-hidden="true" />
                        Aguardando confirmação
                      </span>
                      <span className="eyebrow">{modalityLabel(req.modality)}</span>
                    </div>
                    <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-md)" }}>
                      {req.patientName} — {req.serviceLabel}
                    </strong>
                    <span className="muted">
                      Horário solicitado: <strong>{formatDateTimeSp(req.startsAt, req.timezone)}</strong> ({req.durationMinutes} min)
                    </span>
                  </div>

                  {confirmRejectReqId !== req.id && (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                      <button
                        type="button"
                        className="button"
                        disabled={Boolean(busyKey)}
                        aria-busy={busyKey === `req-approve-${req.id}`}
                        onClick={() => handleRequestDecision(req.id, req.version, "approve")}
                      >
                        Aprovar horário
                      </button>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={Boolean(busyKey)}
                        onClick={() => setConfirmRejectReqId(req.id)}
                      >
                        Recusar
                      </button>
                    </div>
                  )}
                </div>

                {confirmRejectReqId === req.id && (
                  <div className="panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                    <strong style={{ color: "var(--brand-deep)" }}>
                      Confirmar recusa desta solicitação de horário?
                    </strong>
                    <p className="muted">
                      O paciente verá que o pedido não pôde ser confirmado e poderá solicitar nova opção.
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                      <button
                        type="button"
                        className="button button-danger"
                        disabled={Boolean(busyKey)}
                        aria-busy={busyKey === `req-reject-${req.id}`}
                        onClick={() => handleRequestDecision(req.id, req.version, "reject")}
                      >
                        Confirmar recusa
                      </button>
                      <button
                        type="button"
                        className="button button-secondary"
                        disabled={Boolean(busyKey)}
                        onClick={() => setConfirmRejectReqId(null)}
                      >
                        Voltar
                      </button>
                    </div>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {/* 2. Agendar nova consulta interna */}
      <section className="panel" aria-labelledby="titulo-novo-agendamento">
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "var(--space-3)",
            marginBottom: "var(--space-4)",
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <h2 id="titulo-novo-agendamento" style={{ fontSize: "var(--text-lg)" }}>
              Agendar consulta para paciente cadastrado ({ws.patients.length} paciente(s))
            </h2>
            <p className="muted">
              Duração, modalidade e intervalos de segurança são aplicados automaticamente pelo catálogo do servidor ({ws.timezone}).
            </p>
          </div>

          <button
            type="button"
            className="button button-secondary"
            onClick={() => {
              clearFeedback();
              setShowPatientForm((prev) => !prev);
            }}
            aria-expanded={showPatientForm}
          >
            {showPatientForm ? "Fechar cadastro de paciente" : "+ Cadastrar paciente"}
          </button>
        </div>

        {showPatientForm && (
          <form
            className="soft-panel form-stack"
            style={{ padding: "var(--space-4)", marginBottom: "var(--space-4)" }}
            onSubmit={handleProvisionPatient}
            noValidate
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
              <strong style={{ color: "var(--brand-deep)" }}>
                Novo cadastro mínimo para agendamento e Portal do paciente
              </strong>
              <p className="muted" style={{ fontSize: "var(--text-sm)" }}>
                Registra exclusivamente nome, e-mail e senha inicial (mínimo de 12 caracteres), sem dados clínicos nesta etapa.
              </p>
            </div>

            {patientFormError && (
              <div
                id="novo-paciente-erro"
                className="context-notice context-notice-danger"
                role="alert"
              >
                <p className="form-error">{patientFormError}</p>
              </div>
            )}

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="novo-paciente-nome" className="field-label">
                  Nome do paciente
                </label>
                <input
                  id="novo-paciente-nome"
                  type="text"
                  required
                  maxLength={120}
                  value={newPatientName}
                  onChange={(e) => {
                    setNewPatientName(e.target.value);
                    if (patientFormError) setPatientFormError(null);
                  }}
                  aria-invalid={
                    Boolean(patientFormError) && newPatientName.trim().length < 2
                  }
                  aria-describedby={patientFormError ? "novo-paciente-erro" : undefined}
                  className="field-input"
                  disabled={Boolean(busyKey)}
                />
              </div>

              <div className="field">
                <label htmlFor="novo-paciente-email" className="field-label">
                  E-mail de acesso ao portal
                </label>
                <input
                  id="novo-paciente-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  required
                  maxLength={180}
                  value={newPatientEmail}
                  onChange={(e) => {
                    setNewPatientEmail(e.target.value);
                    if (patientFormError) setPatientFormError(null);
                  }}
                  aria-invalid={
                    Boolean(patientFormError) &&
                    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newPatientEmail.trim())
                  }
                  aria-describedby={patientFormError ? "novo-paciente-erro" : undefined}
                  className="field-input"
                  disabled={Boolean(busyKey)}
                />
              </div>
            </div>

            <div className="field">
              <label htmlFor="novo-paciente-senha" className="field-label">
                Senha inicial provisória (mínimo de 12 caracteres)
              </label>
              <input
                id="novo-paciente-senha"
                type="password"
                required
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
                value={newPatientPassword}
                onChange={(e) => {
                  setNewPatientPassword(e.target.value);
                  if (patientFormError) setPatientFormError(null);
                }}
                aria-invalid={
                  Boolean(patientFormError) && newPatientPassword.length < 12
                }
                aria-describedby={patientFormError ? "novo-paciente-erro" : undefined}
                className="field-input"
                disabled={Boolean(busyKey)}
              />
            </div>

            <div>
              <button
                type="submit"
                className="button"
                disabled={Boolean(busyKey)}
                aria-busy={busyKey === "create-patient"}
              >
                {busyKey === "create-patient" ? "Cadastrando paciente..." : "Salvar acesso do paciente"}
              </button>
            </div>
          </form>
        )}

        {ws.patients.length === 0 ? (
          <div className="context-notice">
            <p className="muted">
              Nenhum paciente cadastrado ainda. Utilize o botão <strong>+ Cadastrar paciente</strong> acima para criar o primeiro acesso e liberar o agendamento.
            </p>
          </div>
        ) : (
          <form className="form-stack" onSubmit={handleCreateAppointment}>
            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="agenda-paciente" className="field-label">
                  Paciente
                </label>
                <select
                  id="agenda-paciente"
                  value={effectivePatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="field-select"
                  disabled={Boolean(busyKey)}
                >
                  {ws.patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.email})
                    </option>
                  ))}
                </select>
              </div>

              <div className="field">
                <label htmlFor="agenda-servico" className="field-label">
                  Serviço do catálogo
                </label>
                <select
                  id="agenda-servico"
                  value={selectedServiceCode}
                  onChange={(e) => {
                    setSelectedServiceCode(e.target.value);
                    setSelectedSlotIso("");
                  }}
                  className="field-select"
                  disabled={Boolean(busyKey)}
                >
                  {ws.services.map((s) => (
                    <option key={s.code} value={s.code}>
                      {s.label} ({s.durationMinutes} min)
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="agenda-horario" className="field-label">
                Horário disponível (próximos 21 dias)
              </label>
              {availableSlotsForCreate.length === 0 ? (
                <div className="context-notice" role="status">
                  <p className="muted">
                    Não há horários livres calculados para este serviço. Adicione uma regra semanal ou abertura extra abaixo.
                  </p>
                </div>
              ) : (
                <select
                  id="agenda-horario"
                  value={effectiveCreateSlot}
                  onChange={(e) => setSelectedSlotIso(e.target.value)}
                  className="field-select"
                  disabled={Boolean(busyKey)}
                >
                  {availableSlotsForCreate.map((slot) => (
                    <option key={slot.startsAt} value={slot.startsAt}>
                      {formatDateTimeSp(slot.startsAt, ws.timezone)}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <button
                type="submit"
                className="button"
                disabled={Boolean(busyKey) || availableSlotsForCreate.length === 0}
                aria-busy={busyKey === "create-appt"}
              >
                {busyKey === "create-appt" ? "Confirmando consulta..." : "Confirmar agendamento"}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 3. Consultas da janela operacional */}
      <section className="panel" aria-labelledby="titulo-consultas-janela" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <h2 id="titulo-consultas-janela" style={{ fontSize: "var(--text-lg)" }}>
              Consultas na janela operacional ({confirmedAppointments.length} confirmada(s))
            </h2>
            <p className="muted">
              Últimos 7 dias, próximos 31 dias e atendimentos confirmados aguardando registro de desfecho.
            </p>
          </div>
        </div>

        {ws.appointments.length > 0 && (
          <div className="form-grid form-grid-2" role="region" aria-label="Filtros da lista de consultas">
            <div className="field">
              <label htmlFor="filtro-consulta-busca" className="field-label">
                Buscar paciente ou serviço
              </label>
              <input
                id="filtro-consulta-busca"
                type="search"
                placeholder="Ex.: nome do paciente ou modalidade"
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                className="field-input"
              />
            </div>

            <div className="form-grid form-grid-2">
              <div className="field">
                <label htmlFor="filtro-consulta-status" className="field-label">
                  Situação
                </label>
                <select
                  id="filtro-consulta-status"
                  value={filterStatus}
                  onChange={(e) =>
                    setFilterStatus(
                      e.target.value as
                        | "ALL"
                        | "CONFIRMED"
                        | "COMPLETED"
                        | "NO_SHOW"
                        | "CANCELLED"
                    )
                  }
                  className="field-select"
                >
                  <option value="ALL">Todas ({ws.appointments.length})</option>
                  <option value="CONFIRMED">Confirmadas ({confirmedAppointments.length})</option>
                  <option value="COMPLETED">Concluídas ({completedAppointments.length})</option>
                  <option value="NO_SHOW">Não compareceu ({noShowAppointments.length})</option>
                  <option value="CANCELLED">Canceladas ({cancelledAppointments.length})</option>
                </select>
              </div>

              <div className="field">
                <label htmlFor="filtro-consulta-modalidade" className="field-label">
                  Modalidade
                </label>
                <select
                  id="filtro-consulta-modalidade"
                  value={filterModality}
                  onChange={(e) =>
                    setFilterModality(e.target.value as "ALL" | "IN_PERSON" | "ONLINE")
                  }
                  className="field-select"
                >
                  <option value="ALL">Todas</option>
                  <option value="IN_PERSON">Presencial</option>
                  <option value="ONLINE">Telemedicina</option>
                </select>
              </div>
            </div>

            {hasActiveFilters && (
              <div
                style={{
                  gridColumn: "1 / -1",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "var(--space-2)",
                }}
              >
                <span className="muted" role="status">
                  Exibindo {filteredAppointments.length} de {ws.appointments.length} consulta(s).
                </span>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={resetAppointmentFilters}
                >
                  Limpar filtros
                </button>
              </div>
            )}
          </div>
        )}

        {ws.appointments.length === 0 ? (
          <p className="muted">Nenhuma consulta registrada nesta janela operacional.</p>
        ) : filteredAppointments.length === 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-3)" }}>
            <p className="muted" role="status">
              Nenhuma consulta corresponde aos filtros selecionados.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                className="button button-secondary"
                onClick={resetAppointmentFilters}
              >
                Limpar filtros
              </button>
            )}
          </div>
        ) : (
          <div className="editorial-list">
            {filteredAppointments.map((appt) => {
              const reschedOptions = ws.slotsByService[appt.serviceCode] ?? [];
              const isConfirmed = appt.status === "CONFIRMED";
              const canRecordOutcome = canRecordAppointmentOutcome(
                appt.status,
                appt.startsAt,
                nowMs
              );
              const statusMeta = getStaffAppointmentStatusMeta(appt.status);
              const hasOpenInline =
                reschedulingId === appt.id ||
                confirmCancelId === appt.id ||
                confirmOutcome?.id === appt.id;

              return (
                <article key={appt.id} className="editorial-row" style={{ flexDirection: "column", alignItems: "stretch" }}>
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "var(--space-3)" }}>
                    <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
                      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "var(--space-2)" }}>
                        <span className={`status-badge ${statusMeta.badgeClass}`.trim()}>
                          <span className="status-badge-dot" aria-hidden="true" />
                          {statusMeta.label}
                        </span>
                        <span className="eyebrow">{modalityLabel(appt.modality)}</span>
                      </div>
                      <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-md)" }}>
                        {appt.patientName} — {appt.serviceLabel}
                      </strong>
                      <span className="muted">
                        {formatDateTimeSp(appt.startsAt, appt.timezone)} • {appt.durationMinutes} min • v{appt.version}
                      </span>
                    </div>

                    {isConfirmed && !hasOpenInline && (
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                        {canRecordOutcome && (
                          <>
                            <button
                              type="button"
                              className="button"
                              disabled={Boolean(busyKey)}
                              onClick={() => {
                                setReschedulingId(null);
                                setConfirmCancelId(null);
                                setConfirmOutcome({ id: appt.id, status: "COMPLETED" });
                              }}
                            >
                              Concluída
                            </button>
                            <button
                              type="button"
                              className="button button-secondary"
                              disabled={Boolean(busyKey)}
                              onClick={() => {
                                setReschedulingId(null);
                                setConfirmCancelId(null);
                                setConfirmOutcome({ id: appt.id, status: "NO_SHOW" });
                              }}
                            >
                              Não compareceu
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="button button-secondary"
                          disabled={Boolean(busyKey) || reschedOptions.length === 0}
                          title={
                            reschedOptions.length === 0
                              ? "Sem horários livres na janela atual para reagendamento"
                              : undefined
                          }
                          onClick={() => {
                            setConfirmOutcome(null);
                            setConfirmCancelId(null);
                            setReschedulingId(appt.id);
                            setRescheduleSlotIso(reschedOptions[0]?.startsAt ?? "");
                          }}
                        >
                          Reagendar
                        </button>
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={Boolean(busyKey)}
                          onClick={() => {
                            setConfirmOutcome(null);
                            setReschedulingId(null);
                            setConfirmCancelId(appt.id);
                          }}
                        >
                          Cancelar
                        </button>
                      </div>
                    )}
                  </div>

                  {confirmOutcome?.id === appt.id && (
                    <div
                      className="soft-panel"
                      role="region"
                      aria-label="Confirmação de desfecho da consulta"
                      style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
                    >
                      <strong style={{ color: "var(--brand-deep)" }}>
                        {confirmOutcome.status === "COMPLETED"
                          ? "Confirmar conclusão desta consulta?"
                          : "Registrar ausência do paciente nesta consulta?"}
                      </strong>
                      <p className="muted">
                        {confirmOutcome.status === "COMPLETED"
                          ? "O atendimento será encerrado como concluído no histórico da agenda e no Portal do paciente."
                          : "A consulta será encerrada como não compareceu, preservando o registro histórico para auditoria."}
                      </p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                        <button
                          type="button"
                          className={
                            confirmOutcome.status === "COMPLETED" ? "button" : "button button-danger"
                          }
                          disabled={Boolean(busyKey)}
                          aria-busy={busyKey === `outcome-${appt.id}`}
                          onClick={() =>
                            handleRecordOutcome(appt.id, confirmOutcome.status, appt.version)
                          }
                        >
                          {confirmOutcome.status === "COMPLETED"
                            ? "Confirmar conclusão"
                            : "Confirmar ausência"}
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          disabled={Boolean(busyKey)}
                          onClick={() => setConfirmOutcome(null)}
                        >
                          Voltar
                        </button>
                      </div>
                    </div>
                  )}

                  {reschedulingId === appt.id && (
                    <div className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                      <label htmlFor={`resched-select-${appt.id}`} className="field-label">
                        Novo horário para reagendamento
                      </label>
                      <select
                        id={`resched-select-${appt.id}`}
                        value={rescheduleSlotIso}
                        onChange={(e) => setRescheduleSlotIso(e.target.value)}
                        className="field-select"
                        disabled={Boolean(busyKey)}
                      >
                        {reschedOptions.map((slot) => (
                          <option key={slot.startsAt} value={slot.startsAt}>
                            {formatDateTimeSp(slot.startsAt, ws.timezone)}
                          </option>
                        ))}
                      </select>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                        <button
                          type="button"
                          className="button"
                          disabled={Boolean(busyKey) || !rescheduleSlotIso}
                          aria-busy={busyKey === `resched-${appt.id}`}
                          onClick={() => handleReschedule(appt.id, appt.version)}
                        >
                          Confirmar novo horário
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          disabled={Boolean(busyKey)}
                          onClick={() => setReschedulingId(null)}
                        >
                          Voltar
                        </button>
                      </div>
                    </div>
                  )}

                  {confirmCancelId === appt.id && (
                    <div className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
                      <strong style={{ color: "var(--brand-deep)" }}>
                        Confirmar cancelamento desta consulta?
                      </strong>
                      <p className="muted">
                        O registro histórico permanece preservado para auditoria e o intervalo volta a ficar disponível.
                      </p>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
                        <button
                          type="button"
                          className="button button-danger"
                          disabled={Boolean(busyKey)}
                          aria-busy={busyKey === `cancel-${appt.id}`}
                          onClick={() => handleCancelAppointment(appt.id)}
                        >
                          Confirmar cancelamento
                        </button>
                        <button
                          type="button"
                          className="button button-secondary"
                          disabled={Boolean(busyKey)}
                          onClick={() => setConfirmCancelId(null)}
                        >
                          Manter consulta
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

      {/* 4. Disponibilidade semanal e exceções */}
      <div className="cards-grid cards-grid-2">
        <section className="panel" aria-labelledby="titulo-regras-semanais" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div>
            <h2 id="titulo-regras-semanais" style={{ fontSize: "var(--text-lg)" }}>
              Regras semanais ({ws.timezone})
            </h2>
            <p className="muted">Janelas recorrentes para cálculo automático dos horários.</p>
          </div>

          {ws.rules.length === 0 ? (
            <p className="muted">Nenhuma regra semanal ativa cadastrada.</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              {ws.rules.map((r) => (
                <li
                  key={r.id}
                  className="soft-panel"
                  style={{
                    padding: "var(--space-3) var(--space-4)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "var(--space-2)",
                  }}
                >
                  <span>
                    <strong style={{ color: "var(--brand-deep)" }}>
                      {WEEKDAY_LABELS_PT[r.dayOfWeek]}
                    </strong>{" "}
                    • {formatMinutesLabel(r.startMinute)} às {formatMinutesLabel(r.endMinute)}
                  </span>
                  {canManageAvailability && (
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleRemoveAvailability(r.id)}
                    >
                      Desativar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canManageAvailability && (
            <form className="form-stack" onSubmit={handleAddRule} style={{ paddingTop: "var(--space-3)", borderTop: "1px solid var(--color-border)" }}>
              <div className="field">
                <label htmlFor="regra-dia" className="field-label">
                  Dia da semana
                </label>
                <select
                  id="regra-dia"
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
                    required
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
                    required
                    disabled={Boolean(busyKey)}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="button button-secondary"
                disabled={Boolean(busyKey)}
                aria-busy={busyKey === "add-rule"}
              >
                + Adicionar regra semanal
              </button>
            </form>
          )}
        </section>

        <section className="panel" aria-labelledby="titulo-excecoes-agenda" style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}>
          <div>
            <h2 id="titulo-excecoes-agenda" style={{ fontSize: "var(--text-lg)" }}>
              Bloqueios e aberturas extras
            </h2>
            <p className="muted">Ajustes pontuais em datas específicas.</p>
          </div>

          {ws.exceptions.length === 0 ? (
            <p className="muted">Nenhum bloqueio ou abertura extra ativa.</p>
          ) : (
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              {ws.exceptions.map((ex) => (
                <li
                  key={ex.id}
                  className="soft-panel"
                  style={{
                    padding: "var(--space-3) var(--space-4)",
                    display: "flex",
                    flexWrap: "wrap",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "var(--space-2)",
                  }}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
                    <span className={`status-badge ${ex.kind === "BLOCK" ? "status-danger" : "status-info"}`} style={{ alignSelf: "flex-start" }}>
                      <span className="status-badge-dot" aria-hidden="true" />
                      {ex.kind === "BLOCK" ? "Bloqueio" : "Abertura extra"}
                    </span>
                    <span className="muted">
                      {formatDateTimeSp(ex.startsAt, ws.timezone)} → {formatDateTimeSp(ex.endsAt, ws.timezone)}
                    </span>
                  </div>
                  {canManageAvailability && (
                    <button
                      type="button"
                      className="button button-danger"
                      disabled={Boolean(busyKey)}
                      onClick={() => handleRemoveAvailability(ex.id)}
                    >
                      Remover
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {canManageAvailability && (
            <form className="form-stack" onSubmit={handleAddException} style={{ paddingTop: "var(--space-3)", borderTop: "1px solid var(--color-border)" }}>
              <div className="form-grid form-grid-2">
                <div className="field">
                  <label htmlFor="excecao-tipo" className="field-label">
                    Tipo de ajuste
                  </label>
                  <select
                    id="excecao-tipo"
                    value={exceptionKind}
                    onChange={(e) => setExceptionKind(e.target.value as "BLOCK" | "EXTRA_OPENING")}
                    className="field-select"
                    disabled={Boolean(busyKey)}
                  >
                    <option value="BLOCK">Bloqueio de agenda</option>
                    <option value="EXTRA_OPENING">Abertura extra</option>
                  </select>
                </div>

                <div className="field">
                  <label htmlFor="excecao-data" className="field-label">
                    Data
                  </label>
                  <input
                    id="excecao-data"
                    type="date"
                    value={exceptionDate}
                    onChange={(e) => setExceptionDate(e.target.value)}
                    className="field-input"
                    required
                    disabled={Boolean(busyKey)}
                  />
                </div>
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
                    required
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
                    required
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
                + Registrar exceção
              </button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}
