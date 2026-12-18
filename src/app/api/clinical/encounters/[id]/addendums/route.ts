import { z } from "zod";
import { readBoundedJson, validateCanonicalOrigin } from "@/server/http/request-guards";
import {
  clinicalErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { CLINICAL_ADDENDUM_MAX_CHARS } from "@/modules/clinical/encounter-content.mjs";
import { addClinicalEncounterAddendum } from "@/modules/clinical/encounters-store";

export const dynamic = "force-dynamic";

const AddendumSchema = z
  .object({ text: z.string().min(1).max(CLINICAL_ADDENDUM_MAX_CHARS) })
  .strict();

/**
 * Registra adendo aditivo em prontuário finalizado (CFM 1.821/2007).
 * O adendo nunca altera o conteúdo original; exige sessão "fresca" (G4-A).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const auth = await requireClinicalActor(request, "write");
  if (!auth.ok) return auth.response;

  // Até 8000 caracteres, com folga para UTF-8 multibyte e JSON.
  const bodyCheck = await readBoundedJson(request, 64 * 1024);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = AddendumSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Informe o texto do adendo dentro do limite permitido." },
      400
    );
  }

  const { id } = await context.params;

  try {
    const rate = await enforceClinicalRateLimit("clinical:encounter-addendum", auth.actor, 30);
    if (!rate.ok) return rate.response;

    const res = await addClinicalEncounterAddendum(auth.actor, id, { text: parsed.data.text });
    if (!res.ok) return clinicalErrorResponse(res.code);

    return clinicalJson({ ok: true, addendum: res.data }, 201);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível registrar o adendo agora." },
      500
    );
  }
}
