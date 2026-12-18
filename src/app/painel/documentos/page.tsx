import type { Metadata } from "next";
import { requirePatientDocumentPage } from "@/server/auth/guards";
import { listOwnPatientDocuments } from "@/modules/clinical/documents-store";
import { listOwnIssuedDocuments } from "@/modules/clinical/issued-documents-store";
import { DashboardPageHeader } from "@/components/dashboard/page-header";
import { PatientDocumentsWorkspace } from "@/components/clinical/patient-documents-workspace";

export const metadata: Metadata = {
  title: "Meus documentos",
};

/**
 * Cofre privado do paciente (Fase 6C) — `/painel/documentos`.
 *
 * - Guard exclusivo de `PATIENT` via `patient.document`; titularidade derivada da
 *   sessão no servidor (`patientUserId: actor.userId`), nunca de query/body.
 * - Equipe (`SECRETARY`, `ADMIN` isolado, `DOCTOR`) é redirecionada para `/painel`
 *   sem revelar o módulo.
 * - A listagem não expõe identificadores internos nem nome original de arquivo.
 */
export default async function PainelDocumentosPage() {
  const actor = await requirePatientDocumentPage();

  const [res, issuedRes] = await Promise.all([
    listOwnPatientDocuments(actor),
    listOwnIssuedDocuments(actor),
  ]);

  return (
    <>
      <DashboardPageHeader
        eyebrow="Portal do paciente"
        title="Meus documentos"
        description="Envie exames e documentos pessoais em PDF, JPEG ou PNG e baixe quando precisar. Os arquivos ficam em armazenamento privado e só podem ser acessados por você. Documentos emitidos pelo consultório também aparecem aqui."
      />

      {!res.ok ? (
        <div className="context-notice">
          <p className="muted">
            Seu perfil de paciente ainda está sendo preparado pela recepção. Assim que estiver
            disponível, você poderá enviar e baixar seus documentos aqui.
          </p>
        </div>
      ) : (
        <PatientDocumentsWorkspace
          initialItems={res.items}
          initialIssuedItems={issuedRes.ok ? issuedRes.items : []}
        />
      )}
    </>
  );
}
