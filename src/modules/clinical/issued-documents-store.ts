import "server-only";
import { randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  buildClinicalEnvelopeAad,
  decryptClinicalText,
  encryptClinicalText,
  readClinicalEncryptionKey,
  sha256Hex,
} from "@/modules/clinical/crypto.mjs";
import {
  canonicalizeIssuedDocumentContent,
  parseIssuedDocumentCanonicalContent,
  type IssuedDocumentContentError,
  type IssuedDocumentType,
} from "@/modules/clinical/issued-document-content.mjs";
import {
  buildIssuedDocumentFilename,
  buildIssuedDocumentHtml,
} from "@/modules/clinical/issued-document-format.mjs";
import { isClinicalStepUpFresh } from "@/modules/clinical/step-up.mjs";
import { resolveProfessionalPresentation } from "@/modules/settings/institutional.mjs";

/**
 * Documentos clínicos emitidos para impressão (Fase 6B) — domínio/persistência.
 *
 * - Emissão, listagem e impressão são exclusivas de `ROLES.DOCTOR` (`clinical.read` /
 *   `clinical.write`) e exigem sessão fresca do Gate G4-A (janela de 15 minutos).
 * - O paciente baixa apenas os próprios documentos (`patient.document`, titularidade
 *   derivada da sessão); o `patientId` nunca vem do cliente como autoridade.
 * - O conteúdo existe apenas como envelope AES-256-GCM; a chave vem do ambiente e a
 *   ausência dela falha fechado (`ENCRYPTION_UNAVAILABLE`).
 * - `contentSha256` cobre o conteúdo canônico e é reverificado em toda leitura.
 * - O emitido é imutável: não há função de edição nem de exclusão.
 * - Sem assinatura eletrônica: o documento é impresso e assinado/carimbado no papel.
 * - Auditoria registra apenas ação, ator, titular, tipo e UUID — nunca texto clínico.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type IssuedDocumentResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "PATIENT_NOT_FOUND"
        | "APPOINTMENT_NOT_FOUND"
        | "STEP_UP_REQUIRED"
        | "ENCRYPTION_UNAVAILABLE"
        | "INTEGRITY_MISMATCH"
        | IssuedDocumentContentError;
    };

export interface IssuedClinicalDocumentDto {
  id: string;
  type: IssuedDocumentType;
  createdAt: string;
}

export interface IssuedClinicalDocumentPrintableDto {
  document: IssuedClinicalDocumentDto;
  html: string;
  filename: string;
}

const DOCUMENT_DTO_SELECT = {
  id: true,
  type: true,
  createdAt: true,
} as const;

function toDto(row: {
  id: string;
  type: IssuedDocumentType;
  createdAt: Date;
}): IssuedClinicalDocumentDto {
  return {
    id: row.id,
    type: row.type,
    createdAt: row.createdAt.toISOString(),
  };
}

function isDoctor(actor: VerifiedActor): boolean {
  return (
    canAccess(actor, PERMISSIONS.CLINICAL_READ) &&
    canAccess(actor, PERMISSIONS.CLINICAL_WRITE)
  );
}

function canUseOwnDocuments(actor: VerifiedActor): boolean {
  return canAccess(actor, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: actor.userId });
}

async function resolveOwnDoctorId(actor: VerifiedActor): Promise<string | null> {
  const prisma = getPrisma();
  const doctor = await prisma.doctor.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  return doctor?.id ?? null;
}

async function hasFreshClinicalStepUp(actor: VerifiedActor): Promise<boolean> {
  const prisma = getPrisma();
  const session = await prisma.session.findFirst({
    where: { id: actor.sessionId, userId: actor.userId },
    select: { clinicalStepUpAt: true },
  });
  return isClinicalStepUpFresh(session?.clinicalStepUpAt ?? null);
}

function issuedDocumentAad(documentId: string): string {
  return buildClinicalEnvelopeAad({
    resourceType: "IssuedClinicalDocument",
    resourceId: documentId,
    field: "content",
  });
}

interface ProfessionalView {
  displayName: string;
  titleLabel: string;
  crm: string;
  rqe: string;
  contactPhone: string;
  contactEmail: string;
  clinicAddress: string;
}

async function resolveProfessionalView(
  prisma: PrismaClient,
  doctorId: string
): Promise<ProfessionalView> {
  const [doctor, settings] = await Promise.all([
    prisma.doctor.findUnique({ where: { id: doctorId }, select: { displayName: true } }),
    prisma.clinicSettings.findUnique({
      where: { singletonKey: "default" },
      select: {
        professionalTitleMode: true,
        crm: true,
        rqe: true,
        contactEmail: true,
        contactPhone: true,
        clinicAddress: true,
      },
    }),
  ]);

  const presentation = resolveProfessionalPresentation(settings?.professionalTitleMode ?? null);

  return {
    displayName: doctor?.displayName ?? "",
    titleLabel: presentation.titleLabel,
    crm: settings?.crm ?? "",
    rqe: settings?.rqe ?? "",
    contactPhone: settings?.contactPhone ?? "",
    contactEmail: settings?.contactEmail ?? "",
    clinicAddress: settings?.clinicAddress ?? "",
  };
}

interface PrintableRow {
  id: string;
  type: IssuedDocumentType;
  contentCiphertext: string;
  contentIv: string;
  contentAuthTag: string;
  contentSha256: string;
  createdAt: Date;
}

/**
 * Decifra, confere o `contentSha256` e compõe o HTML imprimível.
 * Qualquer divergência responde `INTEGRITY_MISMATCH` sem exibir conteúdo.
 */
function buildPrintableDto(
  row: PrintableRow,
  keyRing: { key: Buffer; keyVersion: number },
  patientName: string,
  professional: ProfessionalView
): IssuedClinicalDocumentPrintableDto | null {
  let canonical: string;
  try {
    canonical = decryptClinicalText(
      {
        iv: row.contentIv,
        authTag: row.contentAuthTag,
        ciphertext: row.contentCiphertext,
      },
      { key: keyRing.key, aad: issuedDocumentAad(row.id) }
    );
  } catch {
    return null;
  }

  if (sha256Hex(canonical) !== row.contentSha256) return null;

  const content = parseIssuedDocumentCanonicalContent(row.type, canonical);
  if (!content) return null;

  const html = buildIssuedDocumentHtml({
    type: row.type,
    content,
    issuedAt: row.createdAt.toISOString(),
    patientName,
    professional,
  });
  if (html.length === 0) return null;

  return {
    document: toDto(row),
    html,
    filename: buildIssuedDocumentFilename(row.createdAt.toISOString()),
  };
}

/**
 * Emite um documento clínico para impressão e o registra cifrado.
 * Exige `clinical.write` (exclusivo de `DOCTOR`) e sessão fresca do Gate G4-A.
 */
export async function createIssuedDocument(
  actor: VerifiedActor,
  input: { patientId: string; type: string; content: unknown; appointmentId?: string | null }
): Promise<IssuedDocumentResult<IssuedClinicalDocumentDto>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const rawAppointmentId =
    typeof input?.appointmentId === "string" ? input.appointmentId.trim() : "";
  let appointmentId: string | null = null;
  if (rawAppointmentId.length > 0) {
    if (!UUID_PATTERN.test(rawAppointmentId)) return { ok: false, code: "APPOINTMENT_NOT_FOUND" };
    appointmentId = rawAppointmentId;
  }

  const canonicalResult = canonicalizeIssuedDocumentContent(input?.type, input?.content);
  if (!canonicalResult.ok) return { ok: false, code: canonicalResult.code };

  const prisma = getPrisma();
  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, userId: true },
  });
  if (!patient) return { ok: false, code: "PATIENT_NOT_FOUND" };

  if (appointmentId) {
    // A consulta precisa existir, ser do paciente selecionado e da agenda do médico da sessão.
    const appointment = await prisma.appointment.findFirst({
      where: { id: appointmentId, patientId: patient.id, doctorId },
      select: { id: true },
    });
    if (!appointment) return { ok: false, code: "APPOINTMENT_NOT_FOUND" };
  }

  const documentId = randomUUID();
  const envelope = encryptClinicalText(canonicalResult.canonical, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad: issuedDocumentAad(documentId),
  });
  const contentSha256 = sha256Hex(canonicalResult.canonical);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.issuedClinicalDocument.create({
      data: {
        id: documentId,
        patientId: patient.id,
        doctorId,
        appointmentId,
        type: input.type as IssuedDocumentType,
        contentCiphertext: envelope.ciphertext,
        contentIv: envelope.iv,
        contentAuthTag: envelope.authTag,
        contentKeyVersion: envelope.keyVersion,
        contentSha256,
      },
      select: DOCUMENT_DTO_SELECT,
    });

    await recordAuditEvent(tx, {
      action: "ISSUED_DOCUMENT_CREATED",
      outcome: "ALLOWED",
      source: "CLINICAL_ISSUED_DOCUMENT_API",
      actorUserId: actor.userId,
      subjectUserId: patient.userId,
      resourceType: "IssuedClinicalDocument",
      resourceId: row.id,
    });

    return row;
  });

  return { ok: true, data: toDto(created) };
}

/**
 * Lista somente os metadados dos documentos emitidos do paciente (sem conteúdo clínico).
 */
export async function listIssuedDocumentsForPatient(
  actor: VerifiedActor,
  input: { patientId: string }
): Promise<IssuedDocumentResult<IssuedClinicalDocumentDto[]>> {
  if (!canAccess(actor, PERMISSIONS.CLINICAL_READ)) return { ok: false, code: "FORBIDDEN" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const rows = await prisma.issuedClinicalDocument.findMany({
    where: { patientId, doctorId },
    select: DOCUMENT_DTO_SELECT,
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return { ok: true, data: rows.map(toDto) };
}

/**
 * Prepara o documento emitido para impressão pelo médico responsável.
 * Exige `clinical.read` + sessão fresca (Gate G4-A); divergência de integridade
 * responde `INTEGRITY_MISMATCH` sem exibir nada.
 */
export async function openIssuedDocumentForPrint(
  actor: VerifiedActor,
  documentId: string
): Promise<IssuedDocumentResult<IssuedClinicalDocumentPrintableDto>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const cleanId = typeof documentId === "string" ? documentId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const row = await prisma.issuedClinicalDocument.findFirst({
    where: { id: cleanId, doctorId },
    select: {
      id: true,
      type: true,
      contentCiphertext: true,
      contentIv: true,
      contentAuthTag: true,
      contentSha256: true,
      createdAt: true,
      patient: { select: { userId: true, user: { select: { name: true } } } },
    },
  });
  if (!row) return { ok: false, code: "NOT_FOUND" };

  const professional = await resolveProfessionalView(prisma, doctorId);
  const printable = buildPrintableDto(row, keyRing, row.patient.user.name, professional);
  if (!printable) return { ok: false, code: "INTEGRITY_MISMATCH" };

  await recordAuditEvent(prisma, {
    action: "ISSUED_DOCUMENT_PRINTED",
    outcome: "ALLOWED",
    source: "CLINICAL_ISSUED_DOCUMENT_API",
    actorUserId: actor.userId,
    subjectUserId: row.patient.userId,
    resourceType: "IssuedClinicalDocument",
    resourceId: row.id,
  });

  return { ok: true, data: printable };
}

/**
 * Lista somente os metadados dos documentos emitidos pelo consultório para o titular.
 */
export async function listOwnIssuedDocuments(
  actor: VerifiedActor
): Promise<{ ok: true; items: IssuedClinicalDocumentDto[] } | { ok: false; code: "FORBIDDEN" }> {
  if (!canUseOwnDocuments(actor)) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!patient) return { ok: false, code: "FORBIDDEN" };

  const rows = await prisma.issuedClinicalDocument.findMany({
    where: { patientId: patient.id },
    select: DOCUMENT_DTO_SELECT,
    orderBy: { createdAt: "desc" },
    take: 50,
  });

  return { ok: true, items: rows.map(toDto) };
}

/**
 * Entrega o documento emitido ao próprio paciente, como anexo HTML autenticado.
 * Terceiros recebem `NOT_FOUND` (sem revelar recurso protegido) e a negativa é auditada.
 */
export async function openOwnIssuedDocumentForDownload(
  actor: VerifiedActor,
  documentId: string
): Promise<IssuedDocumentResult<IssuedClinicalDocumentPrintableDto>> {
  if (!canUseOwnDocuments(actor)) return { ok: false, code: "FORBIDDEN" };

  const cleanId = typeof documentId === "string" ? documentId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const prisma = getPrisma();
  const row = await prisma.issuedClinicalDocument.findFirst({
    where: { id: cleanId, patient: { userId: actor.userId } },
    select: {
      id: true,
      type: true,
      doctorId: true,
      contentCiphertext: true,
      contentIv: true,
      contentAuthTag: true,
      contentSha256: true,
      createdAt: true,
      patient: { select: { user: { select: { name: true } } } },
    },
  });

  if (!row) {
    await recordAuditEvent(prisma, {
      action: "ISSUED_DOCUMENT_DOWNLOAD_DENIED",
      outcome: "DENIED",
      source: "PATIENT_ISSUED_DOCUMENT_DOWNLOAD",
      actorUserId: actor.userId,
      resourceType: "IssuedClinicalDocument",
      resourceId: cleanId,
    });
    return { ok: false, code: "NOT_FOUND" };
  }

  const professional = await resolveProfessionalView(prisma, row.doctorId);
  const printable = buildPrintableDto(row, keyRing, row.patient.user.name, professional);
  if (!printable) return { ok: false, code: "INTEGRITY_MISMATCH" };

  await recordAuditEvent(prisma, {
    action: "ISSUED_DOCUMENT_DOWNLOADED",
    outcome: "ALLOWED",
    source: "PATIENT_ISSUED_DOCUMENT_DOWNLOAD",
    actorUserId: actor.userId,
    subjectUserId: actor.userId,
    resourceType: "IssuedClinicalDocument",
    resourceId: row.id,
  });

  return { ok: true, data: printable };
}
