import "server-only";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  buildClinicalEnvelopeAad,
  decryptClinicalText,
  readClinicalEncryptionKey,
  sha256Hex,
  sha256HexBytes,
} from "@/modules/clinical/crypto.mjs";
import { detectPrivateDocumentMimeType } from "@/modules/clinical/document-files.mjs";
import { parseClinicalEncounterCanonicalContent } from "@/modules/clinical/encounter-content.mjs";
import { parseClinicalSummaryCanonicalContent } from "@/modules/clinical/summary-content.mjs";
import { isClinicalStepUpFresh } from "@/modules/clinical/step-up.mjs";
import {
  buildPatientRecordExportHtml,
  buildRecordExportFilename,
  RECORD_EXPORT_EMBEDDABLE_MIME_TYPES,
  RECORD_EXPORT_EMBED_MAX_DOCUMENTS,
  RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES,
  type ClinicalRecordExportDocumentInput,
  type ClinicalRecordExportEncounterInput,
  type ClinicalRecordExportSummaryInput,
  type RecordExportEmbedSkipReason,
} from "@/modules/clinical/record-export-format.mjs";
import { readPrivateObject } from "@/providers/storage/private-storage";
import { loadActiveSupportContactsForClinicalView } from "@/modules/clinical/support-contacts-store";
import { DOCTOR_CONFIG } from "@/config/doctor";

/**
 * Cópia integral do prontuário (Fase 6A — PEP) — domínio/persistência.
 *
 * - Acesso exclusivo de `ROLES.DOCTOR` via `clinical.read`; `SECRETARY`, `ADMIN`
 *   isolado e `PATIENT` são negados pela política.
 * - Exige sessão fresca do Gate G4-A: exportar histórico é operação clínica sensível.
 * - Reúne o resumo clínico, os prontuários do paciente na agenda do médico da sessão
 *   (com adendos) e os documentos privados: metadados sempre e, quando o orçamento
 *   permite, o conteúdo do arquivo embutido como `data:` URI. Nunca expõe `storageKey`,
 *   nome original de arquivo, contato, e-mail ou telefone.
 * - Todo conteúdo narrativo é decifrado em memória e reverificado por `SHA-256`
 *   (`INTEGRITY_MISMATCH` sem exibição de dado em divergência). Cada arquivo lido do
 *   cofre também é conferido contra o `sha256` e o tipo declarados no banco: divergência
 *   falha fechado (`INTEGRITY_MISMATCH`) em vez de embutir bytes trocados.
 * - A leitura dos arquivos é sequencial e limitada por orçamento de bytes e de
 *   quantidade (`RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES`/`RECORD_EXPORT_EMBED_MAX_DOCUMENTS`);
 *   acima do limite o documento permanece listado apenas com metadados, com motivo
 *   explícito. Arquivo ausente ou storage indisponível não bloqueia a cópia.
 * - A entrega é um HTML autocontido e imprimível, por endpoint autenticado, com
 *   `Content-Disposition: attachment`, `nosniff` e `private, no-store`.
 * - Auditoria registra apenas ação, ator, titular, tipo e UUID — nunca texto clínico.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClinicalRecordExportResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "PATIENT_NOT_FOUND"
        | "STEP_UP_REQUIRED"
        | "ENCRYPTION_UNAVAILABLE"
        | "INTEGRITY_MISMATCH";
    };

export interface ClinicalRecordExportPayload {
  html: string;
  filename: string;
}

function isClinicalReader(actor: VerifiedActor): boolean {
  return canAccess(actor, PERMISSIONS.CLINICAL_READ);
}

async function hasFreshClinicalStepUp(actor: VerifiedActor): Promise<boolean> {
  const prisma = getPrisma();
  const session = await prisma.session.findFirst({
    where: { id: actor.sessionId, userId: actor.userId },
    select: { clinicalStepUpAt: true },
  });
  return isClinicalStepUpFresh(session?.clinicalStepUpAt ?? null);
}

function summaryAad(summaryId: string): string {
  return buildClinicalEnvelopeAad({
    resourceType: "PatientClinicalSummary",
    resourceId: summaryId,
    field: "narrative",
  });
}

function encounterAad(encounterId: string): string {
  return buildClinicalEnvelopeAad({
    resourceType: "ClinicalEncounter",
    resourceId: encounterId,
    field: "narrative",
  });
}

function addendumAad(addendumId: string): string {
  return buildClinicalEnvelopeAad({
    resourceType: "ClinicalEncounterAddendum",
    resourceId: addendumId,
    field: "narrative",
  });
}

interface EncryptedSummaryRow {
  id: string;
  version: number;
  updatedAt: Date;
  contentCiphertext: string | null;
  contentIv: string | null;
  contentAuthTag: string | null;
}

interface EncryptedAddendumRow {
  id: string;
  createdAt: Date;
  contentCiphertext: string;
  contentIv: string;
  contentAuthTag: string;
  contentSha256: string;
}

interface EncryptedEncounterRow {
  id: string;
  status: "IN_PROGRESS" | "FINALIZED";
  version: number;
  createdAt: Date;
  finalizedAt: Date | null;
  contentCiphertext: string | null;
  contentIv: string | null;
  contentAuthTag: string | null;
  contentSha256: string | null;
  appointment: { startsAt: Date } | null;
  addendums: EncryptedAddendumRow[];
}

function buildSummaryExport(
  row: EncryptedSummaryRow,
  key: Buffer
): ClinicalRecordExportSummaryInput | null {
  let content: Record<string, string> | null = null;
  if (row.contentCiphertext) {
    let canonical: string;
    try {
      canonical = decryptClinicalText(
        {
          iv: row.contentIv ?? "",
          authTag: row.contentAuthTag ?? "",
          ciphertext: row.contentCiphertext,
        },
        { key, aad: summaryAad(row.id) }
      );
    } catch {
      return null;
    }
    content = parseClinicalSummaryCanonicalContent(canonical);
    if (!content) return null;
  }
  return { version: row.version, updatedAt: row.updatedAt.toISOString(), content };
}

function buildEncounterExport(
  row: EncryptedEncounterRow,
  key: Buffer
): ClinicalRecordExportEncounterInput | null {
  let content: Record<string, string> | null = null;
  if (row.contentCiphertext) {
    let canonical: string;
    try {
      canonical = decryptClinicalText(
        {
          iv: row.contentIv ?? "",
          authTag: row.contentAuthTag ?? "",
          ciphertext: row.contentCiphertext,
        },
        { key, aad: encounterAad(row.id) }
      );
    } catch {
      return null;
    }
    if (row.contentSha256 && sha256Hex(canonical) !== row.contentSha256) return null;
    content = parseClinicalEncounterCanonicalContent(canonical);
    if (!content) return null;
  }

  const addendums: Array<{ id: string; createdAt: string; text: string }> = [];
  for (const item of row.addendums) {
    let text: string;
    try {
      text = decryptClinicalText(
        {
          iv: item.contentIv,
          authTag: item.contentAuthTag,
          ciphertext: item.contentCiphertext,
        },
        { key, aad: addendumAad(item.id) }
      );
    } catch {
      return null;
    }
    if (sha256Hex(text) !== item.contentSha256) return null;
    addendums.push({ id: item.id, createdAt: item.createdAt.toISOString(), text });
  }

  return {
    id: row.id,
    status: row.status,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
    finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
    appointmentStartsAt: row.appointment ? row.appointment.startsAt.toISOString() : null,
    contentSha256: row.contentSha256,
    content,
    addendums,
  };
}

interface PrivateDocumentExportRow {
  id: string;
  kind: "EXAM_UPLOAD" | "ISSUED_DOCUMENT";
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  sha256: string;
  storageKey: string;
}

type BoundedReadResult =
  | { ok: true; bytes: Uint8Array }
  | { ok: false; reason: Extract<RecordExportEmbedSkipReason, "SIZE_LIMIT" | "STORAGE_UNAVAILABLE"> };

/**
 * Lê o stream do cofre com teto rígido de bytes: nada acima do orçamento é mantido
 * em memória (o stream é cancelado e o documento fica apenas com metadados).
 */
async function readBoundedPrivateBytes(
  stream: ReadableStream<Uint8Array>,
  maxBytes: number
): Promise<BoundedReadResult> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // Cancelamento best-effort: o resultado já é "acima do orçamento".
        }
        return { ok: false, reason: "SIZE_LIMIT" };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, reason: "STORAGE_UNAVAILABLE" };
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return { ok: true, bytes };
}

/**
 * Monta os documentos privados da cópia: metadados sempre; conteúdo embutido em
 * base64 apenas dentro do orçamento de bytes e de quantidade. A leitura é sequencial
 * (sem `Promise.all` sobre blobs) e cada arquivo é conferido por `sha256` e tipo
 * detectado — divergência interrompe a cópia inteira (`INTEGRITY_MISMATCH`).
 */
async function buildDocumentExports(
  rows: PrivateDocumentExportRow[]
): Promise<
  | { ok: true; documents: ClinicalRecordExportDocumentInput[] }
  | { ok: false; code: "INTEGRITY_MISMATCH" }
> {
  let remainingBytes = RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES;
  let remainingDocuments = RECORD_EXPORT_EMBED_MAX_DOCUMENTS;
  const documents: ClinicalRecordExportDocumentInput[] = [];

  for (const row of rows) {
    const base = {
      kind: row.kind,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      createdAt: row.createdAt.toISOString(),
    };

    if (!RECORD_EXPORT_EMBEDDABLE_MIME_TYPES.includes(row.mimeType)) {
      documents.push({ ...base, embedSkippedReason: null });
      continue;
    }
    if (remainingDocuments <= 0) {
      documents.push({ ...base, embedSkippedReason: "DOCUMENT_LIMIT" });
      continue;
    }
    if (row.sizeBytes > remainingBytes) {
      documents.push({ ...base, embedSkippedReason: "SIZE_LIMIT" });
      continue;
    }

    let stream: ReadableStream<Uint8Array> | null = null;
    try {
      stream = await readPrivateObject(row.storageKey);
    } catch {
      stream = null;
    }
    if (!stream) {
      documents.push({ ...base, embedSkippedReason: "STORAGE_UNAVAILABLE" });
      continue;
    }

    const read = await readBoundedPrivateBytes(stream, remainingBytes);
    if (!read.ok) {
      documents.push({ ...base, embedSkippedReason: read.reason });
      continue;
    }

    if (sha256HexBytes(read.bytes) !== row.sha256) return { ok: false, code: "INTEGRITY_MISMATCH" };
    const detected = detectPrivateDocumentMimeType(read.bytes);
    if (detected !== row.mimeType) return { ok: false, code: "INTEGRITY_MISMATCH" };

    remainingBytes -= read.bytes.byteLength;
    remainingDocuments -= 1;
    documents.push({
      ...base,
      embed: { mimeType: detected, base64: Buffer.from(read.bytes).toString("base64") },
    });
  }

  return { ok: true, documents };
}

/**
 * Gera a cópia integral do prontuário do paciente em HTML autocontido.
 * Exige `clinical.read` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A.
 */
export async function buildPatientRecordExport(
  actor: VerifiedActor,
  input: { patientId: string }
): Promise<ClinicalRecordExportResult<ClinicalRecordExportPayload>> {
  if (!isClinicalReader(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "NOT_FOUND" };

  const prisma = getPrisma();
  const doctor = await prisma.doctor.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!doctor) return { ok: false, code: "FORBIDDEN" };

  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, userId: true, user: { select: { name: true } } },
  });
  if (!patient) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const [summaryRow, encounterRows, documentRows] = await Promise.all([
    prisma.patientClinicalSummary.findUnique({
      where: { patientId: patient.id },
      select: {
        id: true,
        version: true,
        updatedAt: true,
        contentCiphertext: true,
        contentIv: true,
        contentAuthTag: true,
      },
    }),
    prisma.clinicalEncounter.findMany({
      where: { patientId: patient.id, doctorId: doctor.id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        status: true,
        version: true,
        createdAt: true,
        finalizedAt: true,
        contentCiphertext: true,
        contentIv: true,
        contentAuthTag: true,
        contentSha256: true,
        appointment: { select: { startsAt: true } },
        addendums: {
          orderBy: [{ createdAt: "asc" }, { id: "asc" }],
          select: {
            id: true,
            createdAt: true,
            contentCiphertext: true,
            contentIv: true,
            contentAuthTag: true,
            contentSha256: true,
          },
        },
      },
    }),
    prisma.privateDocument.findMany({
      where: { patientId: patient.id },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: {
        id: true,
        kind: true,
        mimeType: true,
        sizeBytes: true,
        createdAt: true,
        sha256: true,
        storageKey: true,
      },
    }),
  ]);

  let summary: ClinicalRecordExportSummaryInput | null = null;
  if (summaryRow) {
    summary = buildSummaryExport(summaryRow, keyRing.key);
    if (!summary) return { ok: false, code: "INTEGRITY_MISMATCH" };
  }

  const encounters: ClinicalRecordExportEncounterInput[] = [];
  for (const row of encounterRows) {
    const exported = buildEncounterExport(row, keyRing.key);
    if (!exported) return { ok: false, code: "INTEGRITY_MISMATCH" };
    encounters.push(exported);
  }

  const documentResult = await buildDocumentExports(documentRows);
  if (!documentResult.ok) return { ok: false, code: "INTEGRITY_MISMATCH" };
  const documents = documentResult.documents;

  const contactsResult = await loadActiveSupportContactsForClinicalView(patient.id);
  if (!contactsResult.ok) return { ok: false, code: contactsResult.code };

  const generatedAt = new Date().toISOString();
  const html = buildPatientRecordExportHtml({
    patientName: patient.user.name,
    doctorName: DOCTOR_CONFIG.name,
    generatedAt,
    summary,
    supportContacts: contactsResult.contacts,
    encounters,
    documents,
  });

  await recordAuditEvent(prisma, {
    action: "PATIENT_RECORD_EXPORTED",
    outcome: "ALLOWED",
    source: "CLINICAL_EXPORT_API",
    actorUserId: actor.userId,
    subjectUserId: patient.userId,
    resourceType: "Patient",
    resourceId: patient.id,
  });

  return { ok: true, data: { html, filename: buildRecordExportFilename(generatedAt) } };
}
