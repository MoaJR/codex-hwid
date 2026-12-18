import {
  clinicalDocumentErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { openPatientDocumentForDoctor } from "@/modules/clinical/documents-store";

export const dynamic = "force-dynamic";

/**
 * Entrega autenticada de documento privado do paciente ao médico responsável
 * (Fase 6C — leitura clínica). Exige `clinical.read` e sessão fresca (Gate G4-A);
 * o arquivo é transmitido pelo servidor, como anexo, com `nosniff` e sem cache.
 * Nenhuma URL pública é emitida e nenhuma identidade de paciente vem do cliente.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireClinicalActor(request, "read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const rate = await enforceClinicalRateLimit("clinical:document-download", auth.actor, 60);
    if (!rate.ok) return rate.response;

    const res = await openPatientDocumentForDoctor(auth.actor, id);
    if (!res.ok) return clinicalDocumentErrorResponse(res.code);

    return new Response(res.stream, {
      status: 200,
      headers: {
        "Content-Type": res.document.mimeType,
        "Content-Disposition": `attachment; filename="documento-${res.document.id}.${res.document.extension}"`,
        "Content-Length": String(res.document.sizeBytes),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível baixar o documento agora." },
      500
    );
  }
}
