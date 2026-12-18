"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarPlus,
  CalendarRange,
  ClipboardList,
  FileText,
  RefreshCw,
} from "lucide-react";
import { PanelDialog } from "@/components/dashboard/panel-dialog";
import { PanelAvatar } from "@/components/dashboard/panel-avatar";
import { PanelList, PanelListItem } from "@/components/dashboard/panel-list";
import type { PatientDetailDto } from "@/modules/patients/patient-directory-store";

interface EncounterMeta {
  id: string;
  status: "DRAFT" | "FINALIZED";
  createdAt: string;
  finalizedAt: string | null;
  version: number;
}

function formatDateTimeSp(iso: string | null, timezone = "America/Sao_Paulo"): string {
  if (!iso) return "—";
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
    return "—";
  }
}

function formatDateSp(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

function StatusBadge({ status }: { status: PatientDetailDto["upcoming"][number]["status"] }) {
  if (status === "CONFIRMED") {
    return (
      <span className="status-badge status-success">
        <span className="status-badge-dot" aria-hidden="true" />
        Confirmada
      </span>
    );
  }
  if (status === "COMPLETED") {
    return (
      <span className="status-badge status-info">
        <span className="status-badge-dot" aria-hidden="true" />
        Concluída
      </span>
    );
  }
  if (status === "NO_SHOW") {
    return (
      <span className="status-badge status-warning">
        <span className="status-badge-dot" aria-hidden="true" />
        Ausência
      </span>
    );
  }
  return (
    <span className="status-badge status-danger">
      <span className="status-badge-dot" aria-hidden="true" />
      Cancelada
    </span>
  );
}

export function PatientDetailDrawer({
  open,
  patient,
  canReadClinical,
  onClose,
  onSchedule,
}: {
  open: boolean;
  patient: { id: string; name: string; email: string } | null;
  canReadClinical: boolean;
  onClose: () => void;
  onSchedule: (patientId: string) => void;
}) {
  const [detail, setDetail] = useState<PatientDetailDto | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [encounters, setEncounters] = useState<EncounterMeta[]>([]);
  const [encountersLoading, setEncountersLoading] = useState(false);
  const [encountersFailed, setEncountersFailed] = useState(false);

  const patientId = patient?.id ?? "";

  useEffect(() => {
    if (!open || !patientId) return;
    const controller = new AbortController();
    setDetail(null);
    setFailed(false);
    setLoading(true);
    (async () => {
      try {
        const response = await fetch(`/api/medico/patients/${encodeURIComponent(patientId)}`, {
          headers: { Accept: "application/json" },
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("failed");
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; detail?: PatientDetailDto }
          | null;
        if (controller.signal.aborted) return;
        if (data?.ok && data.detail) {
          setDetail(data.detail);
        } else {
          setFailed(true);
        }
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    })();
    return () => controller.abort();
  }, [open, patientId, reloadKey]);

  useEffect(() => {
    if (!open || !patientId || !canReadClinical) {
      setEncounters([]);
      setEncountersFailed(false);
      setEncountersLoading(false);
      return;
    }
    const controller = new AbortController();
    setEncounters([]);
    setEncountersFailed(false);
    setEncountersLoading(true);
    (async () => {
      try {
        const response = await fetch(
          `/api/clinical/encounters?patientId=${encodeURIComponent(patientId)}`,
          {
            headers: { Accept: "application/json" },
            cache: "no-store",
            signal: controller.signal,
          }
        );
        if (!response.ok) throw new Error("failed");
        const data = (await response.json().catch(() => null)) as
          | { ok?: boolean; items?: EncounterMeta[] }
          | null;
        if (controller.signal.aborted) return;
        setEncounters(Array.isArray(data?.items) ? data.items : []);
      } catch {
        if (!controller.signal.aborted) setEncountersFailed(true);
      } finally {
        if (!controller.signal.aborted) setEncountersLoading(false);
      }
    })();
    return () => controller.abort();
  }, [open, patientId, canReadClinical, reloadKey]);

  const timezone = detail?.timezone ?? "America/Sao_Paulo";

  if (!patient) return null;

  return (
    <PanelDialog
      open={open}
      onClose={onClose}
      variant="drawer"
      eyebrow="Ficha do paciente"
      title={patient.name}
      description={patient.email}
      footer={
        <>
          <button type="button" className="button button-secondary" onClick={onClose}>
            Fechar
          </button>
          <button type="button" className="button" onClick={() => onSchedule(patient.id)}>
            <CalendarPlus className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Agendar consulta</span>
          </button>
        </>
      }
    >
      <div className="action-cluster">
        <PanelAvatar name={patient.name} size="lg" accent />
        <div style={{ display: "flex", flexDirection: "column", gap: "4px", minWidth: 0 }}>
          <strong style={{ color: "var(--brand-deep)", overflowWrap: "anywhere" }}>
            {patient.name}
          </strong>
          <span className="muted" style={{ overflowWrap: "anywhere" }}>
            {patient.email}
          </span>
          <div className="action-cluster">
            <span className="status-badge status-info">
              <span className="status-badge-dot" aria-hidden="true" />
              Acesso ao Portal ativo
            </span>
            {detail && detail.pendingRequests.length > 0 && (
              <span className="status-badge status-warning">
                <span className="status-badge-dot" aria-hidden="true" />
                {detail.pendingRequests.length} solicitação(ões)
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="panel-quick-grid">
        <button
          type="button"
          className="panel-quick-tile"
          onClick={() => onSchedule(patient.id)}
        >
          <span className="icon-chip" aria-hidden="true">
            <CalendarPlus className="site-icon" focusable="false" />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
            <span className="panel-quick-tile-title">Agendar consulta</span>
            <span className="panel-quick-tile-sub">Escolher serviço e horário livre</span>
          </span>
        </button>

        <Link
          href={`/painel/agenda?tab=consultas&patientId=${encodeURIComponent(patient.id)}`}
          className="panel-quick-tile"
        >
          <span className="icon-chip" aria-hidden="true">
            <CalendarRange className="site-icon" focusable="false" />
          </span>
          <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
            <span className="panel-quick-tile-title">Ver na agenda</span>
            <span className="panel-quick-tile-sub">Consultas na janela operacional</span>
          </span>
        </Link>

        {canReadClinical && (
          <Link
            href={`/painel/prontuarios?paciente=${encodeURIComponent(patient.id)}`}
            className="panel-quick-tile"
            prefetch={false}
          >
            <span className="icon-chip" aria-hidden="true">
              <FileText className="site-icon" focusable="false" />
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
              <span className="panel-quick-tile-title">Ver prontuários</span>
              <span className="panel-quick-tile-sub">Exige reautenticação do médico</span>
            </span>
          </Link>
        )}

        {canReadClinical && (
          <Link
            href={`/painel/documentos-emitidos?paciente=${encodeURIComponent(patient.id)}`}
            className="panel-quick-tile"
            prefetch={false}
          >
            <span className="icon-chip" aria-hidden="true">
              <ClipboardList className="site-icon" focusable="false" />
            </span>
            <span style={{ display: "flex", flexDirection: "column", gap: "2px", minWidth: 0 }}>
              <span className="panel-quick-tile-title">Emitir documento</span>
              <span className="panel-quick-tile-sub">Receita, atestado, exames ou laudo</span>
            </span>
          </Link>
        )}
      </div>


      {loading && (
        <div className="context-notice" role="status">
          <p className="muted">Carregando ficha operacional do paciente...</p>
        </div>
      )}

      {failed && !loading && (
        <div className="context-notice context-notice-danger" role="alert">
          <p className="form-error">Não foi possível carregar a ficha deste paciente.</p>
          <div>
            <button
              type="button"
              className="button button-secondary button-sm"
              onClick={() => setReloadKey((key) => key + 1)}
            >
              <RefreshCw className="site-icon-sm" aria-hidden="true" focusable="false" />
              <span>Tentar novamente</span>
            </button>
          </div>
        </div>
      )}

      {detail && (
        <>
          <section aria-label="Dados operacionais do paciente">
            <div className="panel-detail-grid">
              <div className="panel-detail-card">
                <span className="panel-detail-label">E-mail de acesso</span>
                <span className="panel-detail-value">{detail.patient.email}</span>
              </div>
              <div className="panel-detail-card">
                <span className="panel-detail-label">Cadastrado em</span>
                <span className="panel-detail-value">
                  {formatDateSp(detail.patient.createdAt)}
                </span>
              </div>
              <div className="panel-detail-card">
                <span className="panel-detail-label">Próxima consulta</span>
                <span className="panel-detail-value">
                  {detail.upcoming[0]
                    ? `${formatDateTimeSp(detail.upcoming[0].startsAt, timezone)} • ${detail.upcoming[0].serviceLabel}`
                    : "Sem consulta futura"}
                </span>
              </div>
              <div className="panel-detail-card">
                <span className="panel-detail-label">Solicitações pendentes</span>
                <span className="panel-detail-value">
                  {detail.pendingRequests.length === 0
                    ? "Nenhuma"
                    : `${detail.pendingRequests.length} aguardando decisão`}
                </span>
              </div>
            </div>
          </section>

          {detail.pendingRequests.length > 0 && (
            <section aria-label="Solicitações pendentes" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
              <h3 style={{ fontSize: "var(--text-sm)", color: "var(--brand-deep)" }}>
                Solicitações aguardando decisão
              </h3>
              <PanelList ariaLabel="Solicitações pendentes do paciente">
                {detail.pendingRequests.map((request) => (
                  <PanelListItem
                    key={request.id}
                    title={request.serviceLabel}
                    meta={`${formatDateTimeSp(request.startsAt, timezone)} • ${
                      request.modality === "ONLINE" ? "Telemedicina" : "Presencial"
                    }`}
                    trailing={
                      <span className="status-badge status-warning">
                        <span className="status-badge-dot" aria-hidden="true" />
                        Aguardando
                      </span>
                    }
                  />
                ))}
              </PanelList>
            </section>
          )}

          <section aria-label="Histórico de consultas" style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}>
            <h3 style={{ fontSize: "var(--text-sm)", color: "var(--brand-deep)" }}>
              Consultas recentes
            </h3>
            <div className="panel-detail-grid">
              <div className="panel-detail-card">
                <span className="panel-detail-label">Confirmadas</span>
                <span className="panel-detail-value">{detail.counts.confirmed}</span>
              </div>
              <div className="panel-detail-card">
                <span className="panel-detail-label">Concluídas</span>
                <span className="panel-detail-value">{detail.counts.completed}</span>
              </div>
              <div className="panel-detail-card">
                <span className="panel-detail-label">Canceladas</span>
                <span className="panel-detail-value">{detail.counts.cancelled}</span>
              </div>
              <div className="panel-detail-card">
                <span className="panel-detail-label">Ausências</span>
                <span className="panel-detail-value">{detail.counts.noShow}</span>
              </div>
            </div>
            {detail.history.length === 0 ? (
              <p className="muted">Nenhuma consulta registrada para este paciente.</p>
            ) : (
              <PanelList ariaLabel="Histórico recente de consultas">
                {detail.history.map((appointment) => (
                  <PanelListItem
                    key={appointment.id}
                    title={appointment.serviceLabel}
                    meta={`${formatDateTimeSp(appointment.startsAt, timezone)} • ${
                      appointment.modality === "ONLINE" ? "Telemedicina" : "Presencial"
                    }`}
                    trailing={<StatusBadge status={appointment.status} />}
                  />
                ))}
              </PanelList>
            )}
          </section>


          {canReadClinical && (
            <section
              aria-label="Prontuários do paciente"
              style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
            >
              <div className="action-cluster" style={{ justifyContent: "space-between" }}>
                <h3 style={{ fontSize: "var(--text-sm)", color: "var(--brand-deep)" }}>
                  Prontuários do paciente
                </h3>
                <Link
                  href={`/painel/prontuarios?paciente=${encodeURIComponent(patient.id)}`}
                  className="inline-action-link"
                  prefetch={false}
                >
                  Abrir em Prontuários
                </Link>
              </div>
              <p className="muted">
                O conteúdo clínico só é exibido em Prontuários, exclusivo do médico responsável e
                protegido por reautenticação. Esta ficha mostra apenas metadados.
              </p>

              {encountersLoading && (
                <p className="muted" role="status">
                  Carregando prontuários...
                </p>
              )}

              {encountersFailed && !encountersLoading && (
                <div className="context-notice context-notice-warning" role="status">
                  <p className="muted">Não foi possível listar os prontuários agora.</p>
                </div>
              )}

              {!encountersLoading && !encountersFailed && encounters.length === 0 && (
                <p className="muted">Nenhum prontuário registrado para este paciente.</p>
              )}

              {!encountersLoading && !encountersFailed && encounters.length > 0 && (
                <PanelList ariaLabel="Prontuários registrados">
                  {encounters.slice(0, 5).map((encounter) => (
                    <PanelListItem
                      key={encounter.id}
                      href={`/painel/prontuarios/${encounter.id}`}
                      title={
                        encounter.status === "FINALIZED"
                          ? "Prontuário finalizado"
                          : "Prontuário em rascunho"
                      }
                      meta={`Criado em ${formatDateTimeSp(encounter.createdAt, timezone)} • v${encounter.version}`}
                      trailing={
                        <span
                          className={
                            encounter.status === "FINALIZED"
                              ? "status-badge status-success"
                              : "status-badge status-info"
                          }
                        >
                          <span className="status-badge-dot" aria-hidden="true" />
                          {encounter.status === "FINALIZED" ? "Finalizado" : "Rascunho"}
                        </span>
                      }
                    />
                  ))}
                </PanelList>
              )}
            </section>
          )}
        </>
      )}
    </PanelDialog>
  );
}

