"use client";

import React from "react";
import Link from "next/link";
import { CalendarPlus, CheckCircle2, FilePlus2, FileText, RefreshCw, UserX, XCircle } from "lucide-react";
import {
  canRecordAppointmentOutcome,
  getStaffAppointmentStatusMeta,
} from "@/modules/scheduling/outcomes.mjs";
import type {
  StaffAppointmentDto,
  StaffPatientOptionDto,
} from "@/modules/scheduling/scheduling-store";
import { PanelDialog } from "@/components/dashboard/panel-dialog";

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

export function AppointmentInspectDrawer({
  appointment,
  patient,
  patientAppointments,
  nowMs,
  busyKey,
  canOpenClinicalRecord = false,
  onClose,
  onOpenNewAppointmentForPatient,
  onRequestOutcome,
  onRequestReschedule,
  onRequestQuickShift,
  onRequestCancel,
  onSelectAppointment,
}: {
  appointment: StaffAppointmentDto | null;
  patient: StaffPatientOptionDto | null;
  patientAppointments: StaffAppointmentDto[];
  nowMs: number;
  busyKey: string | null;
  canOpenClinicalRecord?: boolean;
  onClose: () => void;
  onOpenNewAppointmentForPatient: (patientId: string) => void;
  onRequestOutcome: (appt: StaffAppointmentDto, status: "COMPLETED" | "NO_SHOW") => void;
  onRequestReschedule: (appt: StaffAppointmentDto) => void;
  onRequestQuickShift?: (appt: StaffAppointmentDto, deltaMinutes: number) => void;
  onRequestCancel: (appt: StaffAppointmentDto) => void;
  onSelectAppointment: (appt: StaffAppointmentDto) => void;
}) {
  const isOpen = Boolean(appointment || patient);
  const statusMeta = appointment ? getStaffAppointmentStatusMeta(appointment.status) : null;
  const canOutcome = appointment
    ? canRecordAppointmentOutcome(appointment.status, appointment.startsAt, nowMs)
    : false;
  const isConfirmed = appointment?.status === "CONFIRMED";
  const targetPatientId = appointment?.patientId ?? patient?.id ?? "";
  // O atalho leva o prontuário do paciente já apontando para a consulta selecionada,
  // para que o médico abra ou crie o registro vinculado sem procurar na lista.
  const clinicalRecordHref = appointment
    ? `/painel/prontuarios?paciente=${encodeURIComponent(targetPatientId)}&consulta=${encodeURIComponent(appointment.id)}`
    : `/painel/prontuarios?paciente=${encodeURIComponent(targetPatientId)}`;
  // Atalho de emissão: leva ao módulo Documentos emitidos já com o paciente (e a consulta,
  // quando houver) selecionado, para emitir e imprimir durante ou logo após o atendimento.
  const issuedDocumentHref = appointment
    ? `/painel/documentos-emitidos?paciente=${encodeURIComponent(targetPatientId)}&consulta=${encodeURIComponent(appointment.id)}`
    : `/painel/documentos-emitidos?paciente=${encodeURIComponent(targetPatientId)}`;
  const displayName = appointment?.patientName ?? patient?.name ?? "Paciente";

  return (
    <PanelDialog
      open={isOpen}
      onClose={onClose}
      variant="drawer"
      eyebrow={appointment ? "Detalhes do atendimento" : "Ficha operacional do paciente"}
      title={displayName}
      description={
        patient?.email
          ? `Acesso do portal: ${patient.email}`
          : "Visão conectada do atendimento e histórico na janela operacional."
      }
      footer={
        targetPatientId ? (
          <div className="action-cluster">
            {canOpenClinicalRecord && (
              <Link
                href={clinicalRecordHref}
                className="button button-secondary"
                prefetch={false}
              >
                <FileText className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Abrir prontuário</span>
              </Link>
            )}
            {canOpenClinicalRecord && (
              <Link
                href={issuedDocumentHref}
                className="button button-secondary"
                prefetch={false}
              >
                <FilePlus2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                <span>Emitir documento</span>
              </Link>
            )}
            <button
              type="button"
              className="button"
              onClick={() => {
                onClose();
                onOpenNewAppointmentForPatient(targetPatientId);
              }}
            >
              <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>Agendar nova consulta</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {appointment && statusMeta && (
        <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }} aria-label="Consulta selecionada">
          <div className="action-cluster">
            <span className={`status-badge ${statusMeta.badgeClass}`.trim()}>
              <span className="status-badge-dot" aria-hidden="true" />
              {statusMeta.label}
            </span>
            <span className="eyebrow">
              {appointment.modality === "ONLINE" ? "Telemedicina (online)" : "Presencial"}
            </span>
          </div>

          <div className="detail-kv-grid">
            <div className="detail-kv-item">
              <span className="muted">Serviço</span>
              <strong style={{ color: "var(--brand-deep)" }}>{appointment.serviceLabel}</strong>
            </div>
            <div className="detail-kv-item">
              <span className="muted">Data e horário</span>
              <strong style={{ color: "var(--brand-deep)" }}>
                {formatDateTimeSp(appointment.startsAt, appointment.timezone)}
              </strong>
            </div>
            <div className="detail-kv-item">
              <span className="muted">Duração</span>
              <strong style={{ color: "var(--brand-deep)" }}>{appointment.durationMinutes} min</strong>
            </div>
            <div className="detail-kv-item">
              <span className="muted">Versão / Fuso</span>
              <strong style={{ color: "var(--brand-deep)" }}>
                v{appointment.version} • {appointment.timezone}
              </strong>
            </div>
          </div>

          {isConfirmed && (
            <div className="soft-panel" style={{ padding: "var(--space-4)", display: "flex", flexDirection: "column", gap: "var(--space-3)" }}>
              <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                Ações disponíveis
              </strong>
              <div className="action-cluster">
                {canOutcome && (
                  <>
                    <button
                      type="button"
                      className="button button-sm"
                      disabled={Boolean(busyKey)}
                      onClick={() => onRequestOutcome(appointment, "COMPLETED")}
                    >
                      <CheckCircle2 className="site-icon-sm" aria-hidden="true" focusable="false" />
                      <span>Concluída</span>
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      disabled={Boolean(busyKey)}
                      onClick={() => onRequestOutcome(appointment, "NO_SHOW")}
                    >
                      <UserX className="site-icon-sm" aria-hidden="true" focusable="false" />
                      <span>Não compareceu</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  className="button button-secondary button-sm"
                  disabled={Boolean(busyKey)}
                  onClick={() => onRequestReschedule(appointment)}
                >
                  <RefreshCw className="site-icon-sm" aria-hidden="true" focusable="false" />
                  <span>Reagendar</span>
                </button>
                <button
                  type="button"
                  className="button button-danger button-sm"
                  disabled={Boolean(busyKey)}
                  onClick={() => onRequestCancel(appointment)}
                >
                  <XCircle className="site-icon-sm" aria-hidden="true" focusable="false" />
                  <span>Cancelar</span>
                </button>
              </div>

              {onRequestQuickShift && (
                <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)", paddingTop: "var(--space-2)", borderTop: "1px solid var(--color-border)" }}>
                  <span className="muted" style={{ fontSize: "var(--text-xs)", fontWeight: 600 }}>
                    Deslocamento rápido (alternativa acessível ao arraste na grade):
                  </span>
                  <div className="action-cluster">
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      disabled={Boolean(busyKey)}
                      onClick={() => onRequestQuickShift(appointment, -30)}
                    >
                      -30 min
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      disabled={Boolean(busyKey)}
                      onClick={() => onRequestQuickShift(appointment, 30)}
                    >
                      +30 min
                    </button>
                    <button
                      type="button"
                      className="button button-secondary button-sm"
                      disabled={Boolean(busyKey)}
                      onClick={() => onRequestQuickShift(appointment, 24 * 60)}
                    >
                      +1 dia
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      )}

      <section style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }} aria-label="Consultas do paciente na janela">
        <strong style={{ color: "var(--brand-deep)" }}>
          Atendimentos deste paciente na janela ({patientAppointments.length})
        </strong>
        {patientAppointments.length === 0 ? (
          <p className="muted">Nenhuma consulta registrada na janela operacional atual.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            {patientAppointments.map((item) => {
              const meta = getStaffAppointmentStatusMeta(item.status);
              const isSelected = appointment?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className="quick-action-tile"
                  style={
                    isSelected
                      ? {
                          borderColor: "var(--brand-primary)",
                          backgroundColor: "var(--color-surface-tinted)",
                          textAlign: "left",
                        }
                      : { textAlign: "left" }
                  }
                  onClick={() => onSelectAppointment(item)}
                >
                  <div style={{ display: "flex", flexDirection: "column", gap: "2px", flex: 1, minWidth: 0 }}>
                    <strong style={{ color: "var(--brand-deep)", fontSize: "var(--text-sm)" }}>
                      {item.serviceLabel}
                    </strong>
                    <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                      {formatDateTimeSp(item.startsAt, item.timezone)}
                    </span>
                  </div>
                  <span className={`status-badge ${meta.badgeClass}`.trim()}>
                    <span className="status-badge-dot" aria-hidden="true" />
                    {meta.label}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </PanelDialog>
  );
}
