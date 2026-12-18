import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSchedulingPage } from "@/server/auth/guards";
import { getStaffSchedulingWorkspace } from "@/modules/scheduling/scheduling-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { StaffAgendaWorkspace } from "@/components/scheduling/staff-agenda-workspace";

export const metadata: Metadata = {
  title: "Agenda clínica",
};

export default async function PainelAgendaPage({
  searchParams,
}: {
  searchParams: Promise<{
    tab?: string;
    acao?: string;
    status?: string;
    patientId?: string;
    inspect?: string;
  }>;
}) {
  const actor = await requireSchedulingPage();
  const [res, params] = await Promise.all([
    getStaffSchedulingWorkspace(actor),
    searchParams,
  ]);

  if (!res.ok) {
    if (res.code === "FORBIDDEN") {
      redirect("/painel");
    }
    return (
      <>
        <DashboardPageHeader
          eyebrow="Atendimento"
          title="Agenda operacional"
          description="Não foi possível localizar o perfil médico único do consultório."
        />
        <div className="context-notice context-notice-warning">
          <p>Verifique o provisionamento do médico responsável antes de operar a agenda.</p>
        </div>
      </>
    );
  }

  const canManageAvailability = actor.roles.includes("DOCTOR");

  return (
    <StaffAgendaWorkspace
      initialWorkspace={res.workspace}
      canManageAvailability={canManageAvailability}
      canOpenClinicalRecord={canManageAvailability}
      initialQuery={params}
    />
  );
}
