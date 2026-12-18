import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requirePermissionPage } from "@/server/auth/guards";
import { PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  getClinicalAppointmentOption,
  getClinicalPatientOption,
  listClinicalPatientOptions,
  type ClinicalAppointmentOption,
  type ClinicalPatientOption,
} from "@/modules/clinical/records-ui";
import {
  listIssuedDocumentsForPatient,
  type IssuedClinicalDocumentDto,
} from "@/modules/clinical/issued-documents-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { IssuedDocumentWorkspace } from "@/components/clinical/issued-document-workspace";

export const metadata: Metadata = {
  title: "Documentos emitidos",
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

/**
 * Documentos clínicos emitidos para impressão (Fase 6B) — módulo próprio do médico.
 *
 * - `requirePermissionPage(PERMISSIONS.CLINICAL_READ)`: exclusivo de `DOCTOR`; equipe e
 *   paciente são redirecionados para `/painel` sem revelar o módulo.
 * - A seleção de paciente usa `<form method="get">` (`?paciente=<id>`), sem dado clínico
 *   na lista; `?consulta=<appointmentId>` é validado contra o paciente e o médico da
 *   sessão e, quando válido, vincula o documento emitido à consulta da agenda.
 * - Nenhum conteúdo clínico entra no HTML inicial: a seção só lista metadados (tipo e
 *   data) e o conteúdo é gerado sob demanda na rota autenticada de impressão.
 */
export default async function PainelDocumentosEmitidosPage({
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
          title="Documentos emitidos"
          description="Documentos clínicos para impressão, assinatura e carimbo físicos."
        />
        <div className="context-notice context-notice-danger" role="alert">
          <p>Não foi possível carregar a lista de pacientes agora. Tente novamente em instantes.</p>
        </div>
      </>
    );
  }

  let selectedPatient: ClinicalPatientOption | null = null;
  let patientNotFound = false;
  let issuedDocuments: IssuedClinicalDocumentDto[] = [];
  let issuedDocumentsUnavailable = false;
  let selectedAppointment: ClinicalAppointmentOption | null = null;

  if (requestedPatientId.length > 0) {
    const patientRes = await getClinicalPatientOption(actor, requestedPatientId);
    if (patientRes.ok) {
      selectedPatient = patientRes.patient;
      const [issuedRes, appointmentRes] = await Promise.all([
        listIssuedDocumentsForPatient(actor, { patientId: patientRes.patient.id }),
        requestedAppointmentId.length > 0
          ? getClinicalAppointmentOption(actor, {
              patientId: patientRes.patient.id,
              appointmentId: requestedAppointmentId,
            })
          : Promise.resolve({ ok: false as const, code: "NOT_FOUND" as const }),
      ]);
      if (issuedRes.ok) {
        issuedDocuments = issuedRes.data;
      } else {
        issuedDocumentsUnavailable = true;
      }
      if (appointmentRes.ok) {
        selectedAppointment = appointmentRes.appointment;
      }
    } else {
      patientNotFound = true;
    }
  }

  return (
    <>
      <DashboardPageHeader
        eyebrow="Atendimento · Documentos para impressão"
        title="Documentos emitidos"
        description="Preencha, emita e imprima receita simples, atestado médico, pedido de exames ou laudo/relatório. O documento é impresso pelo navegador e assinado/carimbado fisicamente por você — o sistema não realiza assinatura eletrônica."
      />

      <section
        className="panel"
        aria-labelledby="titulo-escolher-paciente-documentos"
        style={{ display: "flex", flexDirection: "column", gap: "var(--space-4)" }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
          <h2 id="titulo-escolher-paciente-documentos" style={{ fontSize: "var(--text-lg)" }}>
            Escolher paciente
          </h2>
          <p className="muted">
            O documento emitido fica vinculado ao paciente escolhido. Dados de saúde não são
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
              para emitir documentos.
            </p>
          </div>
        ) : (
          <form method="get" action="/painel/documentos-emitidos" className="form-stack">
            <div className="field">
              <label className="field-label" htmlFor="documento-emitido-paciente">
                Paciente
              </label>
              <select
                id="documento-emitido-paciente"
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
                Ver documentos do paciente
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

      {selectedPatient && selectedAppointment && (
        <div className="context-notice">
          <p>
            Consulta de {formatDateTimeSp(selectedAppointment.startsAt)} selecionada. O documento
            emitido agora será vinculado a ela.
          </p>
        </div>
      )}

      {selectedPatient && (
        <IssuedDocumentWorkspace
          patientId={selectedPatient.id}
          patientName={selectedPatient.name}
          initialItems={issuedDocuments}
          unavailable={issuedDocumentsUnavailable}
          appointmentId={selectedAppointment?.id ?? null}
        />
      )}

      {!selectedPatient && !patientNotFound && patientsRes.patients.length > 0 && (
        <div className="context-notice">
          <p>Selecione um paciente para emitir um documento ou consultar os já emitidos.</p>
        </div>
      )}
    </>
  );
}

