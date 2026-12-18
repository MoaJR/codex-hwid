import { NextResponse } from "next/server";
import { z } from "zod";
import {
  clinicalExportErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { buildPatientRecordExport } from "@/modules/clinical/record-export";

export const dynamic = "force-dynamic";

const PatientIdSchema = z.string().uuid();

/**
 * Cópia integral do prontuário do paciente (Fase 6A) — `GET` autenticado.
 *
 * - Exige `clinical.read` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A:
 *   sem reautenticação recente responde `403 STEP_UP_REQUIRED`.
 * - Entrega um HTML autocontido e imprimível como anexo (`Content-Disposition:
 *   attachment`), com `nosniff` e `Cache-Control: private, no-store`.
 * - Nunca devolve JSON clínico, `storageKey`, URL pública ou nome original de arquivo;
 *   o nome do arquivo usa apenas a data em `America/Sao_Paulo`.
 * - Nenhum texto clínico vai para log ou auditoria; o evento é `PATIENT_RECORD_EXPORTED`.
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
      {
        error: "VALIDATION_ERROR",
        message: "Informe um paciente válido para gerar a cópia integral do prontuário.",
      },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit("clinical:patient-export", auth.actor, 10);
    if (!rate.ok) return rate.response;

    const res = await buildPatientRecordExport(auth.actor, { patientId: rawPatientId });
    if (!res.ok) return clinicalExportErrorResponse(res.code);

    return new NextResponse(res.data.html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${res.data.filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível gerar a cópia integral agora." },
      500
    );
  }
}
