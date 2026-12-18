import { z } from "zod";
import { readBoundedJson, validateCanonicalOrigin } from "@/server/http/request-guards";
import {
  clinicalIssuedDocumentErrorResponse,
  clinicalJson,
  enforceClinicalRateLimit,
  requireClinicalActor,
} from "@/server/http/clinical-route";
import { ISSUED_DOCUMENT_TYPE_ORDER } from "@/modules/clinical/issued-document-content.mjs";
import {
  createIssuedDocument,
  listIssuedDocumentsForPatient,
} from "@/modules/clinical/issued-documents-store";

export const dynamic = "force-dynamic";

const PatientIdSchema = z.string().uuid();
const MAX_ISSUED_DOCUMENT_BODY_BYTES = 32 * 1024;

/**
 * Campos do envelope: `patientId`, `type` da allowlist de tipos e `content` objeto.
 * Os campos internos de `content` são validados pelo módulo puro do domínio, que
 * rejeita chave desconhecida, limite excedido e conteúdo vazio com códigos estáveis.
 */
const CreateIssuedDocumentSchema = z
  .object({
    patientId: z.string().uuid(),
    type: z.enum(ISSUED_DOCUMENT_TYPE_ORDER),
    content: z.record(z.unknown()),
    appointmentId: z.string().uuid().optional(),
  })
  .strict();

/**
 * Lista os metadados dos documentos emitidos do paciente (Fase 6B).
 * Exclusivo de `DOCTOR` (`clinical.read`); nenhum conteúdo clínico na listagem.
 */
export async function GET(request: Request) {
  const auth = await requireClinicalActor(request, "read");
  if (!auth.ok) return auth.response;

  const rawPatientId = (new URL(request.url).searchParams.get("patientId") ?? "").trim();
  if (!PatientIdSchema.safeParse(rawPatientId).success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Informe um paciente válido para listar os documentos." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit(
      "clinical:issued-document-list",
      auth.actor,
      120
    );
    if (!rate.ok) return rate.response;

    const res = await listIssuedDocumentsForPatient(auth.actor, { patientId: rawPatientId });
    if (!res.ok) return clinicalIssuedDocumentErrorResponse(res.code);

    return clinicalJson({ ok: true, items: res.data }, 200);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível listar os documentos emitidos agora." },
      500
    );
  }
}

/**
 * Emite um documento clínico para impressão (Fase 6B).
 * Sem assinatura eletrônica: o médico imprime, assina e carimba fisicamente.
 * O médico é derivado da sessão; nenhum `doctorId` vem do cliente.
 */
export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const auth = await requireClinicalActor(request, "write");
  if (!auth.ok) return auth.response;

  const bodyCheck = await readBoundedJson(request, MAX_ISSUED_DOCUMENT_BODY_BYTES);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = CreateIssuedDocumentSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return clinicalJson(
      { error: "VALIDATION_ERROR", message: "Dados inválidos para emitir o documento." },
      400
    );
  }

  try {
    const rate = await enforceClinicalRateLimit(
      "clinical:issued-document-create",
      auth.actor,
      30
    );
    if (!rate.ok) return rate.response;

    const res = await createIssuedDocument(auth.actor, {
      patientId: parsed.data.patientId,
      type: parsed.data.type,
      content: parsed.data.content,
      appointmentId: parsed.data.appointmentId ?? null,
    });
    if (!res.ok) return clinicalIssuedDocumentErrorResponse(res.code);

    return clinicalJson({ ok: true, document: res.data }, 201);
  } catch {
    return clinicalJson(
      { error: "INTERNAL_ERROR", message: "Não foi possível emitir o documento agora." },
      500
    );
  }
}
