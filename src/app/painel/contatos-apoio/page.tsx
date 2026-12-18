import type { Metadata } from "next";
import { requirePatientSupportContactPage } from "@/server/auth/guards";
import { listOwnSupportContacts } from "@/modules/clinical/support-contacts-store";
import {
  SUPPORT_CONTACT_CONSENT_TEXT,
  SUPPORT_CONTACT_CONSENT_VERSION,
  SUPPORT_CONTACT_MAX_ACTIVE,
} from "@/modules/clinical/support-contact-content.mjs";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PatientSupportContactsWorkspace } from "@/components/clinical/patient-support-contacts";

export const metadata: Metadata = {
  title: "Contatos de apoio",
};

/**
 * Contatos de apoio do paciente (Fase 6A) — `/painel/contatos-apoio`.
 *
 * - Guard exclusivo de `PATIENT` via `patient.support-contact`; titularidade derivada
 *   da sessão no servidor, nunca de query/body.
 * - Equipe (`SECRETARY`, `ADMIN` isolado, `DOCTOR`) é redirecionada para `/painel`.
 * - Nome, relação e telefone ficam cifrados no banco; a lista já vem decifrada do domínio.
 */
export default async function PainelContatosApoioPage() {
  const actor = await requirePatientSupportContactPage();

  const res = await listOwnSupportContacts(actor);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Portal do paciente"
        title="Contatos de apoio"
        description="Informe pessoas de confiança para situações de cuidado e segurança. O registro só é feito com o seu consentimento e você pode revogar quando quiser."
      />

      {!res.ok ? (
        <div className="context-notice">
          <p className="muted">
            Seus contatos de apoio estão indisponíveis neste momento. Tente novamente mais tarde.
          </p>
        </div>
      ) : (
        <PatientSupportContactsWorkspace
          initialItems={res.data}
          consentText={SUPPORT_CONTACT_CONSENT_TEXT}
          consentVersion={SUPPORT_CONTACT_CONSENT_VERSION}
          maxActive={SUPPORT_CONTACT_MAX_ACTIVE}
        />
      )}
    </>
  );
}
