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
} from "@/modules/clinical/crypto.mjs";
import { parseClinicalEncounterCanonicalContent } from "@/modules/clinical/encounter-content.mjs";
import { parseClinicalSummaryCanonicalContent } from "@/modules/clinical/summary-content.mjs";
import { isClinicalStepUpFresh } from "@/modules/clinical/step-up.mjs";
import {
  buildPatientRecordExportHtml,
  buildRecordExportFilename,
  type ClinicalRecordExportDocumentInput,
  type ClinicalRecordExportEncounterInput,
  type ClinicalRecordExportSummaryInput,
} from "@/modules/clinical/record-export-format.mjs";
import { DOCTOR_CONFIG } from "@/config/doctor";

/**
 * Cópia integral do prontuário (Fase 6A — PEP) — domínio/persistência.
 *
 * - Acesso exclusivo de `ROLES.DOCTOR` via `clinical.read`; `SECRETARY`, `ADMIN`
 *   isolado e `PATIENT` são negados pela política.
 * - Exige sessão fresca do Gate G4-A: exportar histórico é operação clínica sensível.
 * - Reúne o resumo clínico, os prontuários do paciente na agenda do médico da sessão
 *   (com adendos) e apenas os metadados dos documentos privados. Nunca expõe
 *   `storageKey`, nome original de arquivo, contato, e-mail ou telefone.
 * - Todo conteúdo narrativo é decifrado em memória e reverificado por `SHA-256`
 *   (`INTEGRITY_MISMATCH` sem exibição de dado em divergência).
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
      orderBy: [{ createdAt: "asc" }],
      select: { kind: true, mimeType: true, sizeBytes: true, createdAt: true },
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

  const documents: ClinicalRecordExportDocumentInput[] = documentRows.map((row) => ({
    kind: row.kind,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  }));

  const generatedAt = new Date().toISOString();
  const html = buildPatientRecordExportHtml({
    patientName: patient.user.name,
    doctorName: DOCTOR_CONFIG.name,
    generatedAt,
    summary,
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
