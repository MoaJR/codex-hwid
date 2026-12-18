import { z } from "zod";
import { readBoundedJson, validateCanonicalOrigin } from "@/server/http/request-guards";
import {
  clinicalJson,
  clinicalSummaryErrorResponse,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { CLINICAL_SUMMARY_FIELD_LIMITS } from "@/modules/clinical/summary-content.mjs";
import {
  openPatientClinicalSummary,
  savePatientClinicalSummary,
} from "@/modules/clinical/summary-store";

export const dynamic = "force-dynamic";

const PatientIdSchema = z.string().uuid();

/** Campos fixos do resumo clínico: campos desconhecidos são rejeitados. */
const SummarySchema = z
  .object({
    content: z
      .object({
        alergias: z.string().max(CLINICAL_SUMMARY_FIELD_LIMITS.alergias).optional(),
        comorbidades: z.string().max(CLINICAL_SUMMARY_FIELD_LIMITS.comorbidades).optional(),
        medicacoesContinuas: z
          .string()
          .max(CLINICAL_SUMMARY_FIELD_LIMITS.medicacoesContinuas)
          .optional(),
        alertasClinicos: z
          .string()
          .max(CLINICAL_SUMMARY_FIELD_LIMITS.alertasClinicos)
          .optional(),
      })
      .strict(),
    version: z.number().int().min(0),
  })
  .strict();

const MAX_SUMMARY_BODY_BYTES = 16 * 1024;

/**
 * Abre o resumo clínico longitudinal do paciente (Fase 6A).
 * Exclusivo de `DOCTOR` (`clinical.read`) e dependente de sessão fresca (Gate G4-A):
 * sem reautenticação recente o domínio responde `STEP_UP_REQUIRED`.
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
      { error: "VALIDATION_ERROR", message: "Informe um paciente válido para abrir o resumo clínico." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit(
      "clinical:patient-summary-read",
      auth.actor,
      120
    );
    if (!rate.ok) return rate.response;

    const res = await openPatientClinicalSummary(auth.actor, { patientId: rawPatientId });
    if (!res.ok) return clinicalSummaryErrorResponse(res.code);

    return clinicalJson({ ok: true, summary: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível abrir o resumo clínico agora." },
      500
    );
  }
}

/**
 * Salva o resumo clínico com versão otimista. `version: 0` cria o primeiro resumo;
 * versão divergente responde `409 VERSION_CONFLICT` sem sobrescrever a edição concorrente.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ patientId: string }> }
) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const auth = await requireClinicalActor(request, "write");
  if (!auth.ok) return auth.response;

  const bodyCheck = await readBoundedJson(request, MAX_SUMMARY_BODY_BYTES);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = SummarySchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Dados inválidos para salvar o resumo clínico." },
      400
    );
  }

  const { patientId } = await context.params;
  const rawPatientId = (patientId ?? "").trim();
  if (!PatientIdSchema.safeParse(rawPatientId).success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Informe um paciente válido para salvar o resumo clínico." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit(
      "clinical:patient-summary-write",
      auth.actor,
      30
    );
    if (!rate.ok) return rate.response;

    const res = await savePatientClinicalSummary(auth.actor, {
      patientId: rawPatientId,
      content: parsed.data.content,
      version: parsed.data.version,
    });
    if (!res.ok) return clinicalSummaryErrorResponse(res.code);

    return clinicalJson({ ok: true, summary: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível salvar o resumo clínico agora." },
      500
    );
  }
}
