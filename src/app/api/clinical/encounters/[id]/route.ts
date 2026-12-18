import { z } from "zod";
import { readBoundedJson, validateCanonicalOrigin } from "@/server/http/request-guards";
import {
  clinicalErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { CLINICAL_ENCOUNTER_FIELD_LIMITS } from "@/modules/clinical/encounter-content.mjs";
import {
  openClinicalEncounter,
  saveClinicalEncounterDraft,
} from "@/modules/clinical/encounters-store";

export const dynamic = "force-dynamic";

/** Blocos fixos do prontuário: campos desconhecidos são rejeitados. */
const DraftSchema = z
  .object({
    content: z
      .object({
        anamnese: z.string().max(CLINICAL_ENCOUNTER_FIELD_LIMITS.anamnese).optional(),
        exameEstadoMental: z.string().max(CLINICAL_ENCOUNTER_FIELD_LIMITS.exameEstadoMental).optional(),
        hipotesesDiagnosticas: z
          .string()
          .max(CLINICAL_ENCOUNTER_FIELD_LIMITS.hipotesesDiagnosticas)
          .optional(),
        conduta: z.string().max(CLINICAL_ENCOUNTER_FIELD_LIMITS.conduta).optional(),
      })
      .strict(),
    version: z.number().int().min(1),
  })
  .strict();

const MAX_DRAFT_BODY_BYTES = 128 * 1024;

/**
 * Abre um prontuário para leitura/edição (Fase 6A).
 * Exige sessão "fresca" (Gate G4-A): sem reautenticação recente o domínio
 * responde `STEP_UP_REQUIRED` e a UI solicita a senha atual.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireClinicalActor(request, "read");
  if (!auth.ok) return auth.response;

  const { id } = await context.params;

  try {
    const rate = await enforceClinicalRateLimit("clinical:encounter-open", auth.actor, 60);
    if (!rate.ok) return rate.response;

    const res = await openClinicalEncounter(auth.actor, id);
    if (!res.ok) return clinicalErrorResponse(res.code);

    return clinicalJson({ ok: true, encounter: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível abrir o prontuário agora." },
      500
    );
  }
}

/**
 * Salva o rascunho (`IN_PROGRESS`) com versão otimista. Prontuário finalizado é imutável.
 */
export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const auth = await requireClinicalActor(request, "write");
  if (!auth.ok) return auth.response;

  const bodyCheck = await readBoundedJson(request, MAX_DRAFT_BODY_BYTES);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = DraftSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Dados inválidos para salvar o rascunho." },
      400
    );
  }

  const { id } = await context.params;

  try {
    const rate = await enforceClinicalRateLimit("clinical:encounter-save", auth.actor, 60);
    if (!rate.ok) return rate.response;

    const res = await saveClinicalEncounterDraft(auth.actor, id, parsed.data);
    if (!res.ok) return clinicalErrorResponse(res.code);

    return clinicalJson({ ok: true, encounter: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível salvar o rascunho agora." },
      500
    );
  }
}
