import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { requirePermissionPage } from "@/server/auth/guards";
import { PERMISSIONS } from "@/modules/access/policy.mjs";
import { openClinicalEncounter } from "@/modules/clinical/encounters-store";
import { getClinicalPatientOption } from "@/modules/clinical/records-ui";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { EncounterEditor } from "@/components/clinical/encounter-editor";
import { ClinicalStepUpForm } from "@/components/clinical/clinical-step-up-form";

export const metadata: Metadata = {
  title: "Prontuário",
};

/**
 * Prontuário Eletrônico (Fase 6A) — exclusivo de `DOCTOR` via `clinical.read`.
 * A abertura exige sessão "fresca" (Gate G4-A): sem reautenticação recente, a
 * página apresenta o formulário de confirmação de senha antes de exibir conteúdo.
 * Não há `loading.tsx` acima desta rota para preservar o status 404 de `notFound()`.
 */
export default async function PainelProntuarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requirePermissionPage(PERMISSIONS.CLINICAL_READ);
  const { id } = await params;

  const res = await openClinicalEncounter(actor, id);

  if (!res.ok) {
    if (res.code === "FORBIDDEN") redirect("/painel");
    if (res.code === "NOT_FOUND") notFound();

    if (res.code === "STEP_UP_REQUIRED") {
      return (
        <>
          <DashboardPageHeader
            eyebrow="Atendimento · Prontuário eletrônico"
            title="Confirme sua senha atual"
            description="Abrir o prontuário exige confirmação recente da sua senha. A confirmação vale por 15 minutos nesta sessão."
          />
          <section
            className="panel"
            aria-labelledby="titulo-step-up-prontuario"
            style={{
              display: "flex",
              flexDirection: "column",
              gap: "var(--space-4)",
              maxWidth: "520px",
            }}
          >
            <div style={{ display: "flex", flexDirection: "column", gap: "var(--space-1)" }}>
              <h2 id="titulo-step-up-prontuario" style={{ fontSize: "var(--text-lg)" }}>
                Reforço de autenticação
              </h2>
              <p className="muted">
                Por se tratar de dado sensível de saúde, o prontuário só é exibido após confirmar
                sua senha atual. Nenhum conteúdo clínico é enviado antes disso.
              </p>
            </div>
            <ClinicalStepUpForm submitLabel="Confirmar e abrir prontuário" />
          </section>
        </>
      );
    }

    const isIntegrity = res.code === "INTEGRITY_MISMATCH";
    const message =
      res.code === "ENCRYPTION_UNAVAILABLE"
        ? "O prontuário está indisponível neste ambiente porque a criptografia clínica não está configurada. Nenhum conteúdo foi exibido."
        : isIntegrity
          ? "Não foi possível confirmar a integridade deste prontuário. Nenhum conteúdo foi exibido."
          : "Não foi possível abrir o prontuário agora. Tente novamente em instantes.";

    return (
      <>
        <DashboardPageHeader
          eyebrow="Atendimento · Prontuário eletrônico"
          title="Prontuário indisponível"
          description="O registro continua preservado no servidor. Nenhum conteúdo foi exibido."
        />
        <div
          className={`context-notice ${isIntegrity ? "context-notice-danger" : "context-notice-warning"}`}
          role="alert"
        >
          <p>{message}</p>
        </div>
        <div>
          <Link
            href="/painel/prontuarios"
            className="button button-secondary button-sm"
            prefetch={false}
          >
            <ArrowLeft className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Voltar aos prontuários</span>
          </Link>
        </div>
      </>
    );
  }

  const encounter = res.data;
  const patientRes = await getClinicalPatientOption(actor, encounter.patientId);
  const patientName = patientRes.ok ? patientRes.patient.name : "Paciente";

  return (
    <>
      <DashboardPageHeader
        eyebrow="Atendimento · Prontuário eletrônico"
        title={`Prontuário de ${patientName}`}
        description="Conteúdo cifrado no servidor e acesso restrito ao médico responsável. Registro finalizado é imutável; retificações ocorrem por adendo."
        actions={
          <Link
            href={`/painel/prontuarios?paciente=${encounter.patientId}`}
            className="button button-secondary button-sm"
            prefetch={false}
          >
            <ArrowLeft className="site-icon-sm" aria-hidden="true" focusable="false" />
            <span>Voltar aos prontuários</span>
          </Link>
        }
      />

      <EncounterEditor initial={encounter} patientName={patientName} />
    </>
  );
}
