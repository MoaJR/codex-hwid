import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermissionPage } from "@/server/auth/guards";
import { PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  listClinicalEncountersForPatient,
  type ClinicalEncounterDto,
} from "@/modules/clinical/encounters-store";
import {
  getClinicalAppointmentOption,
  getClinicalPatientOption,
  listClinicalPatientOptions,
  type ClinicalAppointmentOption,
  type ClinicalPatientOption,
} from "@/modules/clinical/records-ui";
import {
  listPatientDocumentsForDoctor,
  type PrivateDocumentDto,
} from "@/modules/clinical/documents-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { NewEncounterButton } from "@/components/clinical/new-encounter-button";
import { DoctorPatientDocuments } from "@/components/clinical/doctor-patient-documents";
import { PatientClinicalSummary } from "@/components/clinical/patient-clinical-summary";
import { RecordExportButton } from "@/components/clinical/record-export-button";

export const metadata: Metadata = {
  title: "Prontuários",
};

function formatDateTimeSp(iso: string | null): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date(iso));
  } catch {
    return "—";
  }
}

function EncounterStatusBadge({ status }: { status: ClinicalEncounterDto["status"] }) {
  const isFinalized = status === "FINALIZED";
  return (
    <span className={`status-badge ${isFinalized ? "status-success" : "status-info"}`}>
      <span className="status-badge-dot" aria-hidden="true" />
      {isFinalized ? "Finalizado" : "Rascunho"}
    </span>
  );
}

export default async function PainelProntuariosPage({
  searchParams,
}: {
  searchParams: Promise<{ paciente?: string; consulta?: string }>;
}) {
  const actor = await requirePermissionPage(PERMISSIONS.CLINICAL_READ);
  const params = await searchParams;
  const requestedPatientId = (params.paciente ?? "").trim();
  const requestedAppointmentId = (params.consulta ?? "").trim();

  const patientsRes = await listClinicalPatientOptions(actor);
  if (!patientsRes.ok) {
    if (patientsRes.code === "FORBIDDEN") redirect("/painel");
    return (
      <>
        <DashboardPageHeader
          eyebrow="Atendimento"
          title="Prontuários"
          description="Prontuário eletrônico do médico responsável."
        />
        <div className="context-notice context-notice-danger" role="alert">
          <p>Não foi possível carregar a lista de pacientes agora. Tente novamente em instantes.</p>
        </div>
      </>
    );
  }

  let selectedPatient: ClinicalPatientOption | null = null;
  let patientNotFound = false;
  let encounters: ClinicalEncounterDto[] = [];
  let encountersUnavailable = false;
  let patientDocuments: PrivateDocumentDto[] = [];
  let documentsUnavailable = false;
  let selectedAppointment: ClinicalAppointmentOption | null = null;

  if (requestedPatientId.length > 0) {
    const patientRes = await getClinicalPatientOption(actor, requestedPatientId);
    if (patientRes.ok) {
      selectedPatient = patientRes.patient;
      const [listRes, documentsRes, appointmentRes] = await Promise.all([
        listClinicalEncountersForPatient(actor, {
          patientId: patientRes.patient.id,
        }),
        listPatientDocumentsForDoctor(actor, {
          patientId: patientRes.patient.id,
        }),
        requestedAppointmentId.length > 0
          ? getClinicalAppointmentOption(actor, {
              patientId: patientRes.patient.id,
              appointmentId: requestedAppointmentId,
            })
          : Promise.resolve({ ok: false as const, code: "NOT_FOUND" as const }),
      ]);
      if (appointmentRes.ok) {
        selectedAppointment = appointmentRes.appointment;
      }
      if (listRes.ok) {
        encounters = listRes.data;
      } else {
        encountersUnavailable = true;
      }
      if (documentsRes.ok) {
        patientDocuments = documentsRes.data;
      } else {
        documentsUnavailable = true;
      }
    } else {
      patientNotFound = true;
    }
  }

  // Prontuário já vinculado à consulta selecionada na agenda, quando houver.
  const linkedEncounter = selectedAppointment
    ? (encounters.find((encounter) => encounter.appointmentId === selectedAppointment?.id) ?? null)
    : null;

  return (
    <>
      <DashboardPageHeader
        eyebrow="Atendimento · Prontuário eletrônico"
        title="Prontuários"
        description="Registro clínico longitudinal exclusivo do médico responsável. O conteúdo é cifrado antes da gravação, a finalização torna o prontuário imutável e cada acesso exige confirmação recente da sua senha."
      />

      <section
        className="panel"
        aria-labelledby="titulo-prontuarios-paciente"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
          <h2 id="titulo-prontuarios-paciente" style={{ fontSize: "var(--text-lg)" }}>
            Escolher paciente
          </h2>
          <p className="muted">
            O prontuário é vinculado ao paciente cadastrado na agenda. Dados de saúde não são
            exibidos em listas, notificações ou logs.
          </p>
        </div>

        {patientsRes.patients.length === 0 ? (
          <div className="context-notice">
            <p>
              Nenhum paciente cadastrado ainda. Cadastre pacientes pela{" "}
              <Link href="/painel/agenda" className="inline-action-link">
                Agenda
              </Link>{" "}
              para abrir prontuários.
            </p>
          </div>
        ) : (
          <form method="get" action="/painel/prontuarios" className="form-stack">
            <div className="field">
              <label className="field-label" htmlFor="prontuario-paciente">
                Paciente
              </label>
              <select
                id="prontuario-paciente"
                name="paciente"
                className="field-select"
                defaultValue={selectedPatient?.id ?? ""}
                required
              >
                <option value="">Selecione um paciente</option>
                {patientsRes.patients.map((patient) => (
                  <option key={patient.id} value={patient.id}>
                    {patient.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="action-cluster">
              <button type="submit" className="button">
                Ver prontuários do paciente
              </button>
            </div>
          </form>
        )}
      </section>

      {patientNotFound && (
        <div className="context-notice context-notice-warning" role="status">
          <p>Paciente não encontrado. Selecione um paciente da lista para continuar.</p>
        </div>
      )}

      {selectedPatient && (
        <section
          className="panel"
          aria-labelledby="titulo-lista-prontuarios"
          style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
        >
          <div
            style={{
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: "var(--space-3)",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
              <span className="eyebrow">Paciente selecionado</span>
              <h2 id="titulo-lista-prontuarios" style={{ fontSize: "var(--text-lg)" }}>
                {selectedPatient.name}
              </h2>
            </div>
            <div className="action-cluster" style={{ flexWrap: "wrap" }}>
              {selectedAppointment && linkedEncounter ? (
                <Link
                  href={`/painel/prontuarios/${linkedEncounter.id}`}
                  className="button"
                  prefetch={false}
                >
                  Abrir prontuário da consulta
                </Link>
              ) : (
                <NewEncounterButton
                  patientId={selectedPatient.id}
                  patientName={selectedPatient.name}
                  appointmentId={selectedAppointment?.id ?? null}
                  label={selectedAppointment ? "Novo prontuário da consulta" : "Novo prontuário"}
                />
              )}
            </div>
          </div>

          {selectedAppointment && (
            <div className="context-notice">
              <p>
                {linkedEncounter
                  ? `Consulta de ${formatDateTimeSp(selectedAppointment.startsAt)} já vinculada ao prontuário abaixo.`
                  : `Consulta de ${formatDateTimeSp(selectedAppointment.startsAt)} selecionada na agenda. Abra o prontuário vinculado para registrar o atendimento.`}
              </p>
            </div>
          )}

          {encountersUnavailable ? (
            <div className="context-notice context-notice-danger" role="alert">
              <p>Não foi possível listar os prontuários deste paciente agora.</p>
            </div>
          ) : encounters.length === 0 ? (
            <div
              className="soft-panel"
              style={{ display: "flex", flexDirection: "column", gap: "var(--space-2)" }}
            >
              <strong style={{ color: "var(--brand-deep)" }}>
                Nenhum prontuário registrado para este paciente
              </strong>
              <p className="muted">
                Use o botão “Novo prontuário” para iniciar um rascunho. Você confirmará sua senha
                atual antes de acessar o conteúdo.
              </p>
            </div>
          ) : (
            <ul className="editorial-list" style={{ listStyle: "none", padding: 0, margin: 0 }}>
              {encounters.map((encounter) => (
                <li key={encounter.id} className="editorial-row">
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-1)",
                      minWidth: 0,
                    }}
                  >
                    <div className="action-cluster">
                      <EncounterStatusBadge status={encounter.status} />
                      {selectedAppointment && encounter.appointmentId === selectedAppointment.id && (
                        <span className="eyebrow">Consulta selecionada</span>
                      )}
                      <span className="muted" style={{ fontSize: "var(--text-xs)" }}>
                        Versão {encounter.version}
                      </span>
                    </div>
                    <span className="muted" style={{ fontSize: "var(--text-sm)" }}>
                      Criado em {formatDateTimeSp(encounter.createdAt)}
                      {encounter.finalizedAt
                        ? ` · Finalizado em ${formatDateTimeSp(encounter.finalizedAt)}`
                        : ""}
                    </span>
                  </div>
                  <Link
                    href={`/painel/prontuarios/${encounter.id}`}
                    className="button button-secondary button-sm"
                    prefetch={false}
                  >
                    {encounter.status === "FINALIZED" ? "Abrir prontuário" : "Continuar rascunho"}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {selectedPatient && <PatientClinicalSummary patientId={selectedPatient.id} />}

      {selectedPatient && (
        <DoctorPatientDocuments
          initialItems={patientDocuments}
          unavailable={documentsUnavailable}
        />
      )}

      {selectedPatient && (
        <RecordExportButton patientId={selectedPatient.id} patientName={selectedPatient.name} />
      )}

      {selectedPatient && (
        <section
          className="panel"
          aria-labelledby="titulo-documentos-emitidos"
          style={{ display: "flex", flexDirection: "column", gap: "var(--space-3)" }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
            <span className="eyebrow">Documentos para impressão</span>
            <h2 id="titulo-documentos-emitidos" style={{ fontSize: "var(--text-lg)" }}>
              Documentos emitidos
            </h2>
            <p className="muted">
              Receita simples, atestado médico, pedido de exames e laudo/relatório são preenchidos
              e impressos no módulo Documentos emitidos. O sistema não realiza assinatura
              eletrônica: a via física é assinada e carimbada por você.
            </p>
          </div>
          <div className="action-cluster" style={{ flexWrap: "wrap" }}>
            <Link
              href={`/painel/documentos-emitidos?paciente=${encodeURIComponent(selectedPatient.id)}${
                selectedAppointment
                  ? `&consulta=${encodeURIComponent(selectedAppointment.id)}`
                  : ""
              }`}
              className="button button-secondary"
              prefetch={false}
            >
              Emitir documento para este paciente
            </Link>
          </div>
        </section>
      )}

      {!selectedPatient && !patientNotFound && patientsRes.patients.length > 0 && (
        <div className="context-notice">
          <p>
            Selecione um paciente para consultar o histórico de prontuários ou iniciar um novo
            registro clínico.
          </p>
        </div>
      )}
    </>
  );
}
