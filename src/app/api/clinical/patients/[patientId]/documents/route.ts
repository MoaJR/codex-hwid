import { z } from "zod";
import {
  clinicalDocumentErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { listPatientDocumentsForDoctor } from "@/modules/clinical/documents-store";

export const dynamic = "force-dynamic";

const PatientIdSchema = z.string().uuid();

/**
 * Lista os metadados dos documentos privados de um paciente (Fase 6C — leitura clínica).
 * Exclusivo de `DOCTOR` (`clinical.read`): a lista não traz conteúdo nem `storageKey`,
 * e o download do arquivo exige sessão fresca (Gate G4-A) na rota dedicada.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  const auth = await requireClinicalActor(request, "read");
  if (!auth.ok) return auth.response;

  const { patientId } = await context.params;
  const rawPatientId = (patientId ?? "").trim();
  if (!PatientIdSchema.safeParse(rawPatientId).success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Informe um paciente válido para listar os documentos." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit(
      "clinical:patient-document-list",
      auth.actor,
      120
    );
    if (!rate.ok) return rate.response;

    const res = await listPatientDocumentsForDoctor(auth.actor, { patientId: rawPatientId });
    if (!res.ok) return clinicalDocumentErrorResponse(res.code);

    return clinicalJson({ ok: true, items: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível listar os documentos agora." },
      500
    );
  }
}
