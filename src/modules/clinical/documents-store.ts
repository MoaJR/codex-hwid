import "server-only";
import { randomUUID } from "node:crypto";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  buildPrivateDocumentStorageKey,
  extensionForPrivateDocumentMimeType,
  validatePrivateDocumentUpload,
} from "@/modules/clinical/document-files.mjs";
import { sha256HexBytes } from "@/modules/clinical/crypto.mjs";
import { isClinicalStepUpFresh } from "@/modules/clinical/step-up.mjs";
import {
  getPrivateStorageProviderName,
  putPrivateObject,
  readPrivateObject,
  removePrivateObject,
} from "@/providers/storage/private-storage";

/**
 * Cofre privado de documentos clínicos do paciente (Fase 6C — fundação).
 *
 * Escopo:
 * - Paciente autenticado envia e baixa apenas os próprios documentos.
 * - Titularidade deriva de `Patient.userId` da sessão; nenhum `patientId` do cliente é aceito.
 * - Médico responsável (`clinical.read`, exclusivo de `DOCTOR`) lista os documentos de um
 *   paciente por metadados e baixa o conteúdo somente com sessão fresca (Gate G4-A).
 * - `SECRETARY`, `ADMIN` isolado e `PATIENT` de terceiros são negados pela política.
 * - Arquivo nunca recebe URL pública; entrega somente por endpoint autenticado.
 * - Nenhum texto clínico, nome de arquivo original ou PII vai para auditoria.
 */

export interface PrivateDocumentDto {
  id: string;
  kind: "EXAM_UPLOAD" | "ISSUED_DOCUMENT";
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const DOCUMENT_SELECT = {
  id: true,
  kind: true,
  mimeType: true,
  sizeBytes: true,
  createdAt: true,
} as const;

function toDto(row: {
  id: string;
  kind: "EXAM_UPLOAD" | "ISSUED_DOCUMENT";
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
}): PrivateDocumentDto {
  return {
    id: row.id,
    kind: row.kind,
    mimeType: row.mimeType,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
  };
}

function canUseOwnDocuments(actor: VerifiedActor): boolean {
  return canAccess(actor, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: actor.userId });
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

export type UploadOwnDocumentResult =
  | { ok: true; document: PrivateDocumentDto }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "EMPTY_FILE"
        | "FILE_TOO_LARGE"
        | "UNSUPPORTED_MEDIA_TYPE"
        | "MIME_MISMATCH"
        | "STORAGE_UNAVAILABLE"
        | "STORAGE_FAILED";
    };

export async function uploadOwnPatientDocument(
  actor: VerifiedActor,
  input: { declaredMimeType?: string | null; bytes: Uint8Array }
): Promise<UploadOwnDocumentResult> {
  if (!canUseOwnDocuments(actor)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!patient) {
    await recordAuditEvent(prisma, {
      action: "PRIVATE_DOCUMENT_UPLOAD_DENIED",
      outcome: "DENIED",
      source: "PATIENT_DOCUMENT_UPLOAD",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "PrivateDocument",
    });
    return { ok: false, code: "FORBIDDEN" };
  }

  const validation = validatePrivateDocumentUpload({
    declaredMimeType: input.declaredMimeType ?? "",
    bytes: input.bytes,
  });
  if (!validation.ok) {
    await recordAuditEvent(prisma, {
      action: "PRIVATE_DOCUMENT_UPLOAD_REJECTED",
      outcome: "DENIED",
      source: "PATIENT_DOCUMENT_UPLOAD",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "PrivateDocument",
    });
    return { ok: false, code: validation.code };
  }

  const provider = getPrivateStorageProviderName();
  if (!provider) {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }

  const documentId = randomUUID();
  const storageKey = buildPrivateDocumentStorageKey({
    mimeType: validation.mimeType,
    id: documentId,
  });
  if (!storageKey) {
    return { ok: false, code: "STORAGE_FAILED" };
  }

  const sha256 = sha256HexBytes(input.bytes);

  try {
    await putPrivateObject({
      key: storageKey,
      body: input.bytes,
      contentType: validation.mimeType,
    });
  } catch {
    return { ok: false, code: "STORAGE_FAILED" };
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.privateDocument.create({
        data: {
          id: documentId,
          patientId: patient.id,
          uploadedByUserId: actor.userId,
          kind: "EXAM_UPLOAD",
          storageProvider: provider,
          storageKey,
          mimeType: validation.mimeType,
          sizeBytes: validation.sizeBytes,
          sha256,
        },
        select: DOCUMENT_SELECT,
      });

      await recordAuditEvent(tx, {
        action: "PRIVATE_DOCUMENT_UPLOADED",
        outcome: "ALLOWED",
        source: "PATIENT_DOCUMENT_UPLOAD",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "PrivateDocument",
        resourceId: row.id,
      });

      return row;
    });

    return { ok: true, document: toDto(created) };
  } catch {
    await removePrivateObject(storageKey);
    return { ok: false, code: "STORAGE_FAILED" };
  }
}

export async function listOwnPatientDocuments(
  actor: VerifiedActor
): Promise<{ ok: true; items: PrivateDocumentDto[] } | { ok: false; code: "FORBIDDEN" }> {
  if (!canUseOwnDocuments(actor)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!patient) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const rows = await prisma.privateDocument.findMany({
    where: { patientId: patient.id },
    select: DOCUMENT_SELECT,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return { ok: true, items: rows.map(toDto) };
}

export type OpenOwnDocumentResult =
  | {
      ok: true;
      document: { id: string; mimeType: string; sizeBytes: number; extension: string };
      stream: ReadableStream<Uint8Array>;
    }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "STORAGE_UNAVAILABLE" };

export async function openOwnPatientDocument(
  actor: VerifiedActor,
  documentId: string
): Promise<OpenOwnDocumentResult> {
  if (!canUseOwnDocuments(actor)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const cleanId = typeof documentId === "string" ? documentId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) {
    return { ok: false, code: "NOT_FOUND" };
  }

  const prisma = getPrisma();
  const row = await prisma.privateDocument.findFirst({
    where: {
      id: cleanId,
      patient: { userId: actor.userId },
    },
    select: {
      id: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      patient: { select: { userId: true } },
    },
  });

  if (!row) {
    await recordAuditEvent(prisma, {
      action: "PRIVATE_DOCUMENT_DOWNLOAD_DENIED",
      outcome: "DENIED",
      source: "PATIENT_DOCUMENT_DOWNLOAD",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "PrivateDocument",
      resourceId: cleanId,
    });
    return { ok: false, code: "NOT_FOUND" };
  }

  let stream: ReadableStream<Uint8Array> | null;
  try {
    stream = await readPrivateObject(row.storageKey);
  } catch {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }
  if (!stream) {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }

  await recordAuditEvent(prisma, {
    action: "PRIVATE_DOCUMENT_DOWNLOADED",
    outcome: "ALLOWED",
    source: "PATIENT_DOCUMENT_DOWNLOAD",
    actorUserId: actor.userId,
    subjectUserId: row.patient.userId,
    resourceType: "PrivateDocument",
    resourceId: row.id,
  });

  const extension = extensionForPrivateDocumentMimeType(row.mimeType) ?? "bin";

  return {
    ok: true,
    document: {
      id: row.id,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      extension,
    },
    stream,
  };
}

export type DoctorDocumentResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: "FORBIDDEN" | "NOT_FOUND" | "STEP_UP_REQUIRED" | "STORAGE_UNAVAILABLE";
    };

/**
 * Lista os metadados dos documentos privados de um paciente para o médico
 * responsável (`clinical.read`, exclusivo de `DOCTOR`). A lista não contém conteúdo
 * nem `storageKey`; o download do arquivo exige sessão fresca (Gate G4-A).
 */
export async function listPatientDocumentsForDoctor(
  actor: VerifiedActor,
  input: { patientId: string }
): Promise<DoctorDocumentResult<PrivateDocumentDto[]>> {
  if (!isClinicalReader(actor)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) {
    return { ok: false, code: "NOT_FOUND" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true },
  });
  if (!patient) {
    return { ok: false, code: "NOT_FOUND" };
  }

  const rows = await prisma.privateDocument.findMany({
    where: { patientId: patient.id },
    select: DOCUMENT_SELECT,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return { ok: true, data: rows.map(toDto) };
}

export type OpenDoctorDocumentResult =
  | {
      ok: true;
      document: { id: string; mimeType: string; sizeBytes: number; extension: string };
      stream: ReadableStream<Uint8Array>;
    }
  | {
      ok: false;
      code: "FORBIDDEN" | "NOT_FOUND" | "STEP_UP_REQUIRED" | "STORAGE_UNAVAILABLE";
    };

/**
 * Entrega o conteúdo de um documento privado ao médico responsável.
 * Exige `clinical.read` e sessão fresca (Gate G4-A); documento inexistente responde
 * `NOT_FOUND` sem revelar recurso protegido e cada tentativa é auditada sem PII.
 */
export async function openPatientDocumentForDoctor(
  actor: VerifiedActor,
  documentId: string
): Promise<OpenDoctorDocumentResult> {
  if (!isClinicalReader(actor)) {
    return { ok: false, code: "FORBIDDEN" };
  }
  if (!(await hasFreshClinicalStepUp(actor))) {
    return { ok: false, code: "STEP_UP_REQUIRED" };
  }

  const cleanId = typeof documentId === "string" ? documentId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) {
    return { ok: false, code: "NOT_FOUND" };
  }

  const prisma = getPrisma();
  const row = await prisma.privateDocument.findUnique({
    where: { id: cleanId },
    select: {
      id: true,
      mimeType: true,
      sizeBytes: true,
      storageKey: true,
      patient: { select: { userId: true } },
    },
  });

  if (!row) {
    await recordAuditEvent(prisma, {
      action: "PRIVATE_DOCUMENT_DOWNLOAD_DENIED",
      outcome: "DENIED",
      source: "DOCTOR_DOCUMENT_DOWNLOAD",
      actorUserId: actor.userId,
      resourceType: "PrivateDocument",
      resourceId: cleanId,
    });
    return { ok: false, code: "NOT_FOUND" };
  }

  let stream: ReadableStream<Uint8Array> | null;
  try {
    stream = await readPrivateObject(row.storageKey);
  } catch {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }
  if (!stream) {
    return { ok: false, code: "STORAGE_UNAVAILABLE" };
  }

  await recordAuditEvent(prisma, {
    action: "PRIVATE_DOCUMENT_DOWNLOADED",
    outcome: "ALLOWED",
    source: "DOCTOR_DOCUMENT_DOWNLOAD",
    actorUserId: actor.userId,
    subjectUserId: row.patient.userId,
    resourceType: "PrivateDocument",
    resourceId: row.id,
  });

  const extension = extensionForPrivateDocumentMimeType(row.mimeType) ?? "bin";

  return {
    ok: true,
    document: {
      id: row.id,
      mimeType: row.mimeType,
      sizeBytes: row.sizeBytes,
      extension,
    },
    stream,
  };
}

