import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requirePatientPage } from "@/server/auth/guards";
import { getPatientPortalSchedulingView } from "@/modules/scheduling/scheduling-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PatientPortalWorkspace } from "@/components/scheduling/patient-portal-workspace";

export const metadata: Metadata = {
  title: "Meus atendimentos",
};

export default async function PainelAcompanhamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ acao?: string }>;
}) {
  const actor = await requirePatientPage();
  const [res, params] = await Promise.all([
    getPatientPortalSchedulingView(actor),
    searchParams,
  ]);

  if (!res.ok) {
    if (res.code === "FORBIDDEN") {
      redirect("/painel");
    }
    return (
      <>
        <DashboardPageHeader
          eyebrow="Portal do paciente"
          title="Meus atendimentos"
          description="Seu perfil de paciente ainda está sendo preparado pela recepção."
        />
        <div className="context-notice">
          <p className="muted">
            Caso precise de auxílio imediato, entre em contato com a recepção do consultório.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <DashboardPageHeader
        eyebrow="Portal do paciente"
        title="Meus atendimentos e solicitações"
        description="Acompanhe seus próprios horários confirmados, solicite opções disponíveis do catálogo ou gerencie solicitações em análise."
      />

      <PatientPortalWorkspace
        initialView={res.view}
        initialAction={params.acao}
      />
    </>
  );
}
