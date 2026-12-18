import { z } from "zod";
import { readBoundedJson, validateCanonicalOrigin } from "@/server/http/request-guards";
import {
  clinicalErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import {
  createClinicalEncounter,
  listClinicalEncountersForPatient,
} from "@/modules/clinical/encounters-store";

export const dynamic = "force-dynamic";

const CreateEncounterSchema = z
  .object({
    patientId: z.string().uuid(),
    appointmentId: z.string().uuid().optional(),
  })
  .strict();
const PatientIdSchema = z.string().uuid();

/**
 * Lista os prontuários de um paciente (Fase 6A).
 * Exclusivo de `DOCTOR` (`clinical.read`); o paciente vem validado como UUID e é
 * conferido contra o médico titular na camada de domínio.
 */
export async function GET(request: Request) {
  const auth = await requireClinicalActor(request, "read");
  if (!auth.ok) return auth.response;

  const rawPatientId = (new URL(request.url).searchParams.get("patientId") ?? "").trim();
  if (!PatientIdSchema.safeParse(rawPatientId).success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Informe um paciente válido para listar os prontuários." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit("clinical:encounter-list", auth.actor, 120);
    if (!rate.ok) return rate.response;

    const res = await listClinicalEncountersForPatient(auth.actor, { patientId: rawPatientId });
    if (!res.ok) return clinicalErrorResponse(res.code);

    return clinicalJson({ ok: true, items: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível listar os prontuários agora." },
      500
    );
  }
}

/**
 * Cria um prontuário em rascunho para o paciente informado.
 * O médico é derivado da sessão; nenhum `doctorId` vem do cliente.
 */
export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const auth = await requireClinicalActor(request, "write");
  if (!auth.ok) return auth.response;

  const bodyCheck = await readBoundedJson(request, 1024);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = CreateEncounterSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Dados inválidos para abrir um prontuário." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit("clinical:encounter-create", auth.actor, 30);
    if (!rate.ok) return rate.response;

    const res = await createClinicalEncounter(auth.actor, {
      patientId: parsed.data.patientId,
      appointmentId: parsed.data.appointmentId ?? null,
    });
    if (!res.ok) return clinicalErrorResponse(res.code);

    const reused = res.reused === true;
    return clinicalJson({ ok: true, encounter: res.data, reused }, reused ? 200 : 201);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível abrir o prontuário agora." },
      500
    );
  }
}
