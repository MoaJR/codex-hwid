"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ComputedSlotOption } from "@/modules/scheduling/availability.mjs";
import type {
  ServiceCatalogDto,
  StaffAppointmentDto,
  StaffPatientOptionDto,
  StaffPendingRequestDto,
} from "@/modules/scheduling/scheduling-store";
import { PanelDialog } from "@/components/dashboard/panel-dialog";
import { SlotPicker } from "@/components/scheduling/slot-picker";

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

export function NewAppointmentDialog({
  open,
  onClose,
  patients,
  services,
  slotsByService,
  timezone,
  initialPatientId,
  initialServiceCode,
  initialSlotIso,
  clickedSlotLabel,
  clickedSlotStartsAt,
  canQuickBlock = false,
  onQuickBlockSlot,
  busy,
  errorMsg,
  onSubmit,
  onSwitchToNewPatient,
}: {
  open: boolean;
  onClose: () => void;
  patients: StaffPatientOptionDto[];
  services: ServiceCatalogDto[];
  slotsByService: Record<string, ComputedSlotOption[]>;
  timezone: string;
  initialPatientId?: string;
  initialServiceCode?: string;
  initialSlotIso?: string;
  clickedSlotLabel?: string | null;
  clickedSlotStartsAt?: string | null;
  canQuickBlock?: boolean;
  onQuickBlockSlot?: (startsAtIso: string) => void;
  busy: boolean;
  errorMsg: string | null;
  onSubmit: (payload: { patientId: string; serviceCode: string; startsAt: string }) => Promise<void>;
  onSwitchToNewPatient: () => void;
}) {
  const [patientId, setPatientId] = useState(initialPatientId || patients[0]?.id || "");
  const [serviceCode, setServiceCode] = useState(
    initialServiceCode || services[0]?.code || ""
  );
  const [slotIso, setSlotIso] = useState(initialSlotIso || "");
  const prevSyncKeyRef = useRef<string>("");

  useEffect(() => {
    if (!open) {
      prevSyncKeyRef.current = "";
      return;
    }
    const syncKey = `${initialPatientId ?? ""}|${initialServiceCode ?? ""}|${initialSlotIso ?? ""}`;
    if (prevSyncKeyRef.current === syncKey) {
      return;
    }
    prevSyncKeyRef.current = syncKey;
    setPatientId(
      initialPatientId && patients.some((p) => p.id === initialPatientId)
        ? initialPatientId
        : patients[0]?.id || ""
    );
    setServiceCode(
      initialServiceCode && services.some((s) => s.code === initialServiceCode)
        ? initialServiceCode
        : services[0]?.code || ""
    );
    setSlotIso(initialSlotIso || "");
  }, [
    open,
    initialPatientId,
    initialServiceCode,
    initialSlotIso,
    patients,
    services,
  ]);

  const slots = slotsByService[serviceCode] ?? [];
  const effectivePatientId =
    patientId && patients.some((p) => p.id === patientId) ? patientId : patients[0]?.id ?? "";
  const effectiveSlot =
    slotIso && slots.some((s) => s.startsAt === slotIso) ? slotIso : slots[0]?.startsAt ?? "";

  async function handleFormSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !effectivePatientId || !serviceCode || !effectiveSlot) return;
    await onSubmit({
      patientId: effectivePatientId,
      serviceCode,
      startsAt: effectiveSlot,
    });
  }

  return (
    <PanelDialog
      open={open}
      onClose={onClose}
      variant="modal-lg"
      eyebrow="Agendamento interno"
      title="Agendar nova consulta"
      description={`Duração, modalidade e buffers são aplicados automaticamente pelo catálogo do servidor (${timezone}).`}
    >
      {patients.length === 0 ? (
        <div className="soft-panel" style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
          <strong style={{ color: "var(--brand-deep)" }}>
            Nenhum paciente cadastrado até o momento
          </strong>
          <p className="muted">
            Cadastre primeiro o acesso mínimo do paciente para liberar o agendamento.
          </p>
          <div>
            <button type="button" className="button" onClick={onSwitchToNewPatient}>
              + Cadastrar paciente agora
            </button>
          </div>
        </div>
      ) : (
        <form className="form-stack" onSubmit={handleFormSubmit}>
          {errorMsg && (
            <div className="context-notice context-notice-danger" role="alert">
              <p className="form-error">{errorMsg}</p>
            </div>
          )}

          {clickedSlotLabel && (
            <div className="slot-summary-bar">
              <span style={{ fontSize: "var(--text-sm)", color: "var(--brand-deep)" }}>
                Grade selecionada: <strong>{clickedSlotLabel}</strong>
              </span>
              {canQuickBlock && clickedSlotStartsAt && onQuickBlockSlot && (
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  disabled={busy}
                  onClick={() => onQuickBlockSlot(clickedSlotStartsAt)}
                >
                  Bloquear 1h neste horário
                </button>
              )}
            </div>
          )}

          <div className="field">
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-2)" }}>
              <label htmlFor="agenda-paciente" className="field-label">
                Paciente
              </label>
              <button
                type="button"
                className="inline-action-link"
                style={{ minHeight: "auto", fontSize: "var(--text-xs)" }}
                onClick={onSwitchToNewPatient}
              >
                + Novo paciente
              </button>
            </div>
            <select
              id="agenda-paciente"
              value={effectivePatientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="field-select"
              disabled={busy}
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.email})
                </option>
              ))}
            </select>
          </div>

          <SlotPicker
            services={services}
            selectedServiceCode={serviceCode}
            onSelectService={(code) => {
              setServiceCode(code);
              setSlotIso("");
            }}
            slots={slots}
            selectedSlotIso={effectiveSlot}
            onSelectSlot={setSlotIso}
            timezone={timezone}
            disabled={busy}
            emptyMessage="Não há horários livres calculados para este serviço nos próximos 21 dias. Adicione uma regra semanal ou abertura extra na aba Disponibilidade."
          />

          <div className="action-cluster" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="submit"
              className="button"
              disabled={busy || slots.length === 0 || !effectiveSlot}
              aria-busy={busy}
            >
              {busy ? "Confirmando consulta..." : "Confirmar agendamento"}
            </button>
          </div>
        </form>
      )}
    </PanelDialog>
  );
}

export function NewPatientDialog({
  open,
  onClose,
  busy,
  onSuccess,
}: {
  open: boolean;
  onClose: () => void;
  busy: boolean;
  onSuccess: (patient: { id: string; name: string }) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setSubmitting(false);
    } else {
      setName("");
      setEmail("");
      setPassword("");
      setSubmitting(false);
      setErrorMsg(null);
    }
  }, [open]);

  const isBusy = busy || submitting;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isBusy) return;
    setErrorMsg(null);

    const cleanName = name.trim();
    const cleanEmail = email.trim();

    if (cleanName.length < 2) {
      setErrorMsg("Informe o nome completo do paciente.");
      return;
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg("Informe um e-mail válido para o acesso do paciente.");
      return;
    }
    if (password.length < 12) {
      setErrorMsg("A senha inicial do paciente deve ter pelo menos 12 caracteres.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/medico/patients", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: cleanName,
          email: cleanEmail,
          initialPassword: password,
        }),
      });

      const data = (await response.json().catch(() => null)) as
        | { ok?: boolean; message?: string; patient?: { id: string; name: string } }
        | null;

      if (!response.ok || !data?.ok || !data.patient) {
        setErrorMsg(data?.message ?? "Não foi possível cadastrar o acesso do paciente.");
        return;
      }

      setName("");
      setEmail("");
      setPassword("");
      setErrorMsg(null);
      onSuccess(data.patient);
    } catch {
      setErrorMsg("Falha de conexão ao cadastrar paciente.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PanelDialog
      open={open}
      onClose={onClose}
      eyebrow="Diretório de pacientes"
      title="Cadastrar novo paciente"
      description="Registra exclusivamente nome, e-mail e senha inicial (mínimo de 12 caracteres) para agendamento e Portal do paciente, sem dados clínicos."
    >
      <form className="form-stack" onSubmit={handleSubmit} noValidate>
        {errorMsg && (
          <div id="novo-paciente-erro" className="context-notice context-notice-danger" role="alert">
            <p className="form-error">{errorMsg}</p>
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
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              aria-invalid={Boolean(errorMsg) && name.trim().length < 2 ? "true" : undefined}
              aria-describedby={errorMsg ? "novo-paciente-erro" : undefined}
              className="field-input"
              disabled={isBusy}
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
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              aria-invalid={
                Boolean(errorMsg) && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
                  ? "true"
                  : undefined
              }
              aria-describedby={errorMsg ? "novo-paciente-erro" : undefined}
              className="field-input"
              disabled={isBusy}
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
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            aria-invalid={Boolean(errorMsg) && password.length < 12 ? "true" : undefined}
            aria-describedby={errorMsg ? "novo-paciente-erro" : undefined}
            className="field-input"
            disabled={isBusy}
          />
        </div>

        <div className="action-cluster" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="button button-secondary" onClick={onClose} disabled={isBusy}>
            Cancelar
          </button>
          <button type="submit" className="button" disabled={isBusy} aria-busy={isBusy}>
            {isBusy ? "Cadastrando paciente..." : "Salvar acesso do paciente"}
          </button>
        </div>
      </form>
    </PanelDialog>
  );
}

export function RescheduleAppointmentDialog({
  appointment,
  slots,
  timezone,
  busy,
  onClose,
  onConfirm,
}: {
  appointment: StaffAppointmentDto | null;
  slots: ComputedSlotOption[];
  timezone: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (appointmentId: string, version: number, nextStartsAt: string) => Promise<void>;
}) {
  const [selectedSlot, setSelectedSlot] = useState("");

  useEffect(() => {
    setSelectedSlot("");
  }, [appointment?.id]);

  const effectiveSlot =
    selectedSlot && slots.some((s) => s.startsAt === selectedSlot)
      ? selectedSlot
      : slots[0]?.startsAt ?? "";

  return (
    <PanelDialog
      open={Boolean(appointment)}
      onClose={onClose}
      variant="modal-lg"
      eyebrow="Reagendamento"
      title={appointment ? `Reagendar ${appointment.patientName}` : "Reagendar consulta"}
      description={
        appointment
          ? `Atual: ${formatDateTimeSp(appointment.startsAt, appointment.timezone)} • ${appointment.serviceLabel}`
          : undefined
      }
      footer={
        appointment ? (
          <>
            <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="button"
              className="button"
              disabled={busy || slots.length === 0 || !effectiveSlot}
              aria-busy={busy}
              onClick={() => void onConfirm(appointment.id, appointment.version, effectiveSlot)}
            >
              {busy ? "Reagendando..." : "Confirmar novo horário"}
            </button>
          </>
        ) : undefined
      }
    >
      <SlotPicker
        selectedServiceCode={appointment?.serviceCode ?? ""}
        slots={slots}
        selectedSlotIso={effectiveSlot}
        onSelectSlot={setSelectedSlot}
        timezone={timezone}
        disabled={busy}
        emptyMessage="Não há outros horários livres calculados para este serviço nos próximos 21 dias."
      />
    </PanelDialog>
  );
}

export type PendingStaffConfirm =
  | { kind: "COMPLETED"; appointment: StaffAppointmentDto }
  | { kind: "NO_SHOW"; appointment: StaffAppointmentDto }
  | { kind: "CANCEL"; appointment: StaffAppointmentDto }
  | { kind: "REJECT_REQ"; request: StaffPendingRequestDto }
  | {
      kind: "DRAG_RESCHEDULE";
      appointment: StaffAppointmentDto;
      nextStartsAt: string;
      targetLabel: string;
    };

export function ConfirmStaffActionDialog({
  pending,
  busy,
  onClose,
  onConfirm,
}: {
  pending: PendingStaffConfirm | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const isDanger = pending?.kind === "CANCEL" || pending?.kind === "REJECT_REQ";
  const title = !pending
    ? "Confirmação operacional"
    : pending.kind === "COMPLETED"
      ? "Confirmar conclusão da consulta?"
      : pending.kind === "NO_SHOW"
        ? "Registrar ausência do paciente?"
        : pending.kind === "CANCEL"
          ? "Cancelar esta consulta confirmada?"
          : pending.kind === "DRAG_RESCHEDULE"
            ? "Confirmar reagendamento pelo calendário?"
            : "Recusar solicitação de horário?";

  const description = !pending
    ? undefined
    : pending.kind === "COMPLETED"
      ? "O atendimento será finalizado como concluído com registro auditado."
      : pending.kind === "NO_SHOW"
        ? "A ausência será registrada de forma permanente no histórico operacional."
        : pending.kind === "CANCEL"
          ? "A consulta será marcada como cancelada e o horário voltará a ficar livre na agenda."
          : pending.kind === "DRAG_RESCHEDULE"
            ? `Mover para ${pending.targetLabel} (revalidado pelo servidor com controle de conflito e versão).`
            : "O paciente verá que o horário não pôde ser confirmado e poderá enviar nova opção.";

  const confirmLabel = !pending
    ? "Confirmar"
    : pending.kind === "COMPLETED"
      ? "Confirmar conclusão"
      : pending.kind === "NO_SHOW"
        ? "Confirmar ausência"
        : pending.kind === "CANCEL"
          ? "Confirmar cancelamento"
          : pending.kind === "DRAG_RESCHEDULE"
            ? "Confirmar novo horário"
            : "Confirmar recusa";

  const subjectName = !pending
    ? ""
    : pending.kind === "REJECT_REQ"
      ? pending.request.patientName
      : pending.appointment.patientName;
  const serviceLabel = !pending
    ? ""
    : pending.kind === "REJECT_REQ"
      ? pending.request.serviceLabel
      : pending.appointment.serviceLabel;
  const startsAt = !pending
    ? ""
    : pending.kind === "REJECT_REQ"
      ? formatDateTimeSp(pending.request.startsAt, pending.request.timezone)
      : pending.kind === "DRAG_RESCHEDULE"
        ? `De ${formatDateTimeSp(pending.appointment.startsAt, pending.appointment.timezone)} → ${pending.targetLabel}`
        : formatDateTimeSp(pending.appointment.startsAt, pending.appointment.timezone);

  return (
    <PanelDialog
      open={Boolean(pending)}
      onClose={onClose}
      eyebrow="Confirmação operacional"
      title={title}
      description={description}
      footer={
        pending ? (
          <>
            <button type="button" className="button button-secondary" onClick={onClose} disabled={busy}>
              Voltar
            </button>
            <button
              type="button"
              className={isDanger ? "button button-danger" : "button"}
              disabled={busy}
              aria-busy={busy}
              onClick={() => void onConfirm()}
            >
              {busy ? "Processando..." : confirmLabel}
            </button>
          </>
        ) : undefined
      }
    >
      {pending && (
        <div className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "4px" }}>
          <strong style={{ color: "var(--brand-deep)" }}>
            {subjectName} — {serviceLabel}
          </strong>
          <span className="muted">{startsAt}</span>
        </div>
      )}
    </PanelDialog>
  );
}

export function RequestQuickInspectDialog({
  request,
  busy,
  onClose,
  onApprove,
  onReject,
  onOpenPatientProfile,
}: {
  request: StaffPendingRequestDto | null;
  busy: boolean;
  onClose: () => void;
  onApprove: (req: StaffPendingRequestDto) => void;
  onReject: (req: StaffPendingRequestDto) => void;
  onOpenPatientProfile: (patientId: string) => void;
}) {
  return (
    <PanelDialog
      open={Boolean(request)}
      onClose={onClose}
      eyebrow="Solicitação do Portal do paciente"
      title={request ? request.patientName : "Solicitação pendente"}
      description="Analise e aprove ou recuse o horário solicitado diretamente pela grade."
      footer={
        request ? (
          <>
            <button
              type="button"
              className="button button-ghost button-sm"
              disabled={busy}
              onClick={() => {
                const pid = request.patientId;
                onClose();
                onOpenPatientProfile(pid);
              }}
            >
              Ver ficha do paciente
            </button>
            <button
              type="button"
              className="button button-danger button-sm"
              disabled={busy}
              onClick={() => {
                const target = request;
                onClose();
                onReject(target);
              }}
            >
              Recusar
            </button>
            <button
              type="button"
              className="button button-sm"
              disabled={busy}
              onClick={() => {
                const target = request;
                onClose();
                onApprove(target);
              }}
            >
              Aprovar horário
            </button>
          </>
        ) : undefined
      }
    >
      {request && (
        <div className="detail-kv-grid">
          <div className="detail-kv-item">
            <span className="muted">Serviço solicitado</span>
            <strong style={{ color: "var(--brand-deep)" }}>{request.serviceLabel}</strong>
          </div>
          <div className="detail-kv-item">
            <span className="muted">Modalidade</span>
            <strong style={{ color: "var(--brand-deep)" }}>
              {request.modality === "ONLINE" ? "Telemedicina (online)" : "Presencial"}
            </strong>
          </div>
          <div className="detail-kv-item">
            <span className="muted">Horário desejado</span>
            <strong style={{ color: "var(--brand-deep)" }}>
              {formatDateTimeSp(request.startsAt, request.timezone)}
            </strong>
          </div>
          <div className="detail-kv-item">
            <span className="muted">Duração</span>
            <strong style={{ color: "var(--brand-deep)" }}>{request.durationMinutes} min</strong>
          </div>
        </div>
      )}
    </PanelDialog>
  );
}

export interface SelectedGridRange {
  dateKey: string;
  dateFormatted: string;
  startLabel: string;
  endLabel: string;
  durationMinutes: number;
  startsAtIso: string;
  endsAtIso: string;
}

export function SlotRangeActionDialog({
  range,
  canManageAvailability,
  busy,
  onClose,
  onBookAppointment,
  onCreateBlock,
  onCreateExtraOpening,
}: {
  range: SelectedGridRange | null;
  canManageAvailability: boolean;
  busy: boolean;
  onClose: () => void;
  onBookAppointment: (range: SelectedGridRange) => void;
  onCreateBlock: (range: SelectedGridRange) => void;
  onCreateExtraOpening: (range: SelectedGridRange) => void;
}) {
  return (
    <PanelDialog
      open={Boolean(range)}
      onClose={onClose}
      eyebrow="Intervalo selecionado na grade"
      title={
        range
          ? `${range.dateFormatted} • ${range.startLabel} às ${range.endLabel}`
          : "Intervalo na grade"
      }
      description={
        range
          ? `Duração selecionada: ${range.durationMinutes} minutos. Escolha a operação desejada para este intervalo:`
          : undefined
      }
      footer={
        <button type="button" className="button button-ghost button-sm" onClick={onClose}>
          Fechar
        </button>
      }
    >
      {range && (
        <div className="form-stack">
          <button
            type="button"
            className="button"
            disabled={busy}
            onClick={() => {
              const target = range;
              onClose();
              onBookAppointment(target);
            }}
          >
            + Agendar consulta às {range.startLabel}
          </button>

          {canManageAvailability && (
            <div className="form-grid form-grid-2">
              <button
                type="button"
                className="button button-danger"
                disabled={busy}
                onClick={() => {
                  const target = range;
                  onClose();
                  onCreateBlock(target);
                }}
              >
                Bloquear período ({range.startLabel}–{range.endLabel})
              </button>
              <button
                type="button"
                className="button button-secondary"
                disabled={busy}
                onClick={() => {
                  const target = range;
                  onClose();
                  onCreateExtraOpening(target);
                }}
              >
                Abrir turno extra ({range.startLabel}–{range.endLabel})
              </button>
            </div>
          )}
        </div>
      )}
    </PanelDialog>
  );
}
