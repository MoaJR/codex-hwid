import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePatientDirectoryPage } from "@/server/auth/guards";
import { ROLES } from "@/modules/access/policy.mjs";
import { listPatientDirectory } from "@/modules/patients/patient-directory-store";
import {
  normalizeDirectoryFilter,
  normalizeDirectorySort,
  normalizePatientQuery,
} from "@/modules/patients/directory-filters.mjs";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PatientDirectoryWorkspace } from "@/components/patients/patient-directory-workspace";

export const metadata: Metadata = {
  title: "Pacientes",
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Gestão de pacientes (Fase 7) — `/painel/pacientes`.
 *
 * - `requirePatientDirectoryPage()`: equipe operacional (DOCTOR no próprio perfil ou SECRETARY
 *   na clínica única). `ADMIN` isolado e `PATIENT` redirecionam para `/painel`.
 * - Lista apenas metadados operacionais (identificação mínima, próxima consulta, contadores e
 *   solicitações pendentes). Nenhum conteúdo clínico no HTML inicial.
 * - Prontuários e documentos emitidos aparecem como atalhos somente quando `canReadClinical`
 *   (exclusivo de `DOCTOR`); a leitura clínica continua protegida por `clinical.read` e
 *   reautenticação nas próprias rotas.
 * - Deep links: `?q=`, `?filtro=`, `?ordenar=`, `?paciente=<uuid>` (abre a ficha) e
 *   `?acao=novo-paciente` (abre o cadastro).
 */
export default async function PainelPacientesPage({
  searchParams,
}: {
  searchParams: Promise<{
    q?: string;
    filtro?: string;
    ordenar?: string;
    paciente?: string;
    acao?: string;
  }>;
}) {
  const actor = await requirePatientDirectoryPage();
  const params = await searchParams;

  const res = await listPatientDirectory(actor, { sort: "name" });
  if (!res.ok) {
    if (res.code === "FORBIDDEN") redirect("/painel");
    return (
      <>
        <DashboardPageHeader
          eyebrow="Atendimento · Gestão de pacientes"
          title="Pacientes"
          description="Cadastro, busca e ficha operacional do paciente."
        />
        <div className="context-notice context-notice-danger" role="alert">
          <p>
            Não foi possível carregar o diretório de pacientes agora. Tente novamente em
            instantes.
          </p>
        </div>
      </>
    );
  }

  const rawPatientId = (params.paciente ?? "").trim();
  const initialPatientId = UUID_PATTERN.test(rawPatientId) ? rawPatientId : null;
  const initialFilter = normalizeDirectoryFilter(params.filtro ?? "all");
  const initialSort = normalizeDirectorySort(params.ordenar ?? "name");
  const initialQuery = normalizePatientQuery(params.q ?? "");
  const initialAction = params.acao === "novo-paciente" ? "novo-paciente" : null;
  const canReadClinical = actor.roles.includes(ROLES.DOCTOR);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Atendimento · Gestão de pacientes"
        title="Pacientes"
        description="Cadastre pacientes, pesquise por nome ou e-mail, abra a ficha operacional, agende consultas e acesse os prontuários diretamente. A ficha não exibe dados clínicos: prontuários e documentos emitidos seguem exclusivos do médico responsável, com reautenticação."
      />

      <PatientDirectoryWorkspace
        initialItems={res.items}
        initialSummary={res.summary}
        timezone={res.timezone}
        initialQuery={initialQuery}
        initialFilter={initialFilter}
        initialSort={initialSort}
        canReadClinical={canReadClinical}
        initialPatientId={initialPatientId}
        initialAction={initialAction}
      />
    </>
  );
}
