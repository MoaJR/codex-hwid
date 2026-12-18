import { NextResponse } from "next/server";
import {
  clinicalIssuedDocumentErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { openIssuedDocumentForPrint } from "@/modules/clinical/issued-documents-store";

export const dynamic = "force-dynamic";

/**
 * Documento clínico emitido para impressão (Fase 6B) — `GET` autenticado.
 *
 * - Exige `clinical.read` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A:
 *   sem reautenticação recente responde `403 STEP_UP_REQUIRED`.
 * - Entrega o HTML imprimível `inline` (o médico aciona a impressão do navegador),
 *   com `nosniff` e `Cache-Control: private, no-store`.
 * - Sem `<script>`, sem `<link>` e sem recurso externo; nunca devolve JSON clínico.
 * - O documento não afirma assinatura ou validade eletrônica: a validade vem do
 *   papel impresso, assinado e carimbado pelo médico.
 * - Nenhum texto clínico vai para log ou auditoria; o evento é `ISSUED_DOCUMENT_PRINTED`.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireClinicalActor(request, "read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;
  const rawId = (id ?? "").trim();

  try {
    const rate = await enforceClinicalRateLimit("clinical:issued-document-print", auth.actor, 60);
    if (!rate.ok) return rate.response;

    const res = await openIssuedDocumentForPrint(auth.actor, rawId);
    if (!res.ok) return clinicalIssuedDocumentErrorResponse(res.code);

    return new NextResponse(res.data.html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `inline; filename="${res.data.filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível preparar a impressão agora." },
      500
    );
  }
}
