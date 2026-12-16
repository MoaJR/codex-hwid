import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireSchedulingPage } from "@/server/auth/guards";
import { getStaffSchedulingWorkspace } from "@/modules/scheduling/scheduling-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { StaffAgendaWorkspace } from "@/components/scheduling/staff-agenda-workspace";

export const metadata: Metadata = {
  title: "Agenda clínica",
};

export default async function PainelAgendaPage() {
  const actor = await requireSchedulingPage();
  const res = await getStaffSchedulingWorkspace(actor);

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
    <>
      <DashboardPageHeader
        eyebrow="Atendimento"
        title="Agenda clínica e solicitações"
        description={`Gestão operacional da agenda de ${res.workspace.doctorDisplayName}: fila de solicitações do portal, agendamento interno, reagendamentos, desfechos de atendimento e regras de disponibilidade.`}
      />

      <StaffAgendaWorkspace
        initialWorkspace={res.workspace}
        canManageAvailability={canManageAvailability}
      />
    </>
  );
}
