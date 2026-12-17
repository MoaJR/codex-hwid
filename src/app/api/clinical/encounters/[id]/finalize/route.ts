import { z } from "zod";
import { readBoundedJson, validateCanonicalOrigin } from "@/server/http/request-guards";
import {
  clinicalErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { finalizeClinicalEncounter } from "@/modules/clinical/encounters-store";

export const dynamic = "force-dynamic";

const FinalizeSchema = z.object({ version: z.number().int().min(1) }).strict();

/**
 * Finaliza o prontuário (`IN_PROGRESS` → `FINALIZED`). A partir daqui o conteúdo é
 * imutável e retificações ocorrem apenas por adendo. Exige sessão "fresca" (G4-A).
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const auth = await requireClinicalActor(request, "write");
  if (!auth.ok) return auth.response;

  const bodyCheck = await readBoundedJson(request, 512);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = FinalizeSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Dados inválidos para finalizar o prontuário." },
      400
    );
  }

  const { id } = await context.params;

  try {
    const rate = await enforceClinicalRateLimit("clinical:encounter-finalize", auth.actor, 30);
    if (!rate.ok) return rate.response;

    const res = await finalizeClinicalEncounter(auth.actor, id, parsed.data);
    if (!res.ok) return clinicalErrorResponse(res.code);

    return clinicalJson({ ok: true, encounter: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível finalizar o prontuário agora." },
      500
    );
  }
}
