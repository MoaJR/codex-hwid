import "server-only";
import { randomUUID } from "node:crypto";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  buildClinicalEnvelopeAad,
  decryptClinicalText,
  encryptClinicalText,
  readClinicalEncryptionKey,
} from "@/modules/clinical/crypto.mjs";
import {
  canonicalizeSupportContactContent,
  parseSupportContactCanonicalContent,
  SUPPORT_CONTACT_CONSENT_VERSION,
  SUPPORT_CONTACT_MAX_ACTIVE,
  type SupportContactContent,
} from "@/modules/clinical/support-contact-content.mjs";

/**
 * Contatos de apoio autorizados pelo paciente (Fase 6A — pendência com consentimento).
 *
 * - Escrita e leitura próprias: exclusivas de `PATIENT` via `patient.support-contact`,
 *   sempre com a titularidade derivada da sessão (`Patient.userId === actor.userId`).
 * - `SECRETARY`, `ADMIN` isolado e `DOCTOR` não usam estas funções: o médico lê os
 *   contatos ativos apenas por dentro do resumo clínico e da cópia integral, sob
 *   `clinical.read` e sessão fresca (Gate G4-A).
 * - Nome, relação e telefone existem só como envelope AES-256-GCM com AAD por registro;
 *   sem chave o domínio falha fechado (`ENCRYPTION_UNAVAILABLE`).
 * - Consentimento: o titular aceita o texto vigente (`SUPPORT_CONTACT_CONSENT_VERSION`)
 *   ao registrar; a versão fica persistida com a data. Revogar é aditivo (sem exclusão
 *   física) e o contato revogado deixa de aparecer para o médico.
 * - Auditoria registra apenas ação, ator, titular, tipo e UUID — nunca nome, relação,
 *   telefone, texto clínico, IP ou user-agent.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SupportContactResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "ENCRYPTION_UNAVAILABLE"
        | "INTEGRITY_MISMATCH"
        | "CONSENT_REQUIRED"
        | "MAX_ACTIVE"
        | "VERSION_CONFLICT"
        | "CONTENT_INVALID"
        | "CONTENT_UNKNOWN_FIELD"
        | "CONTENT_FIELD_INVALID"
        | "CONTENT_EMPTY";
    };

export interface PatientSupportContactDto {
  id: string;
  contact: SupportContactContent;
  consentVersion: string;
  consentGrantedAt: string;
  revokedAt: string | null;
  version: number;
  createdAt: string;
}

export interface PatientSupportContactRevokedDto {
  id: string;
  revokedAt: string;
  version: number;
}

export interface SupportContactView {
  name: string;
  relationship: string;
  phone: string;
}

interface SupportContactRow {
  id: string;
  contentCiphertext: string;
  contentIv: string;
  contentAuthTag: string;
  consentVersion: string;
  consentGrantedAt: Date;
  revokedAt: Date | null;
  version: number;
  createdAt: Date;
}

const SUPPORT_CONTACT_SELECT = {
  id: true,
  contentCiphertext: true,
  contentIv: true,
  contentAuthTag: true,
  consentVersion: true,
  consentGrantedAt: true,
  revokedAt: true,
  version: true,
  createdAt: true,
} as const;

function contactAad(contactId: string): string {
  return buildClinicalEnvelopeAad({
    resourceType: "PatientSupportContact",
    resourceId: contactId,
    field: "contact",
  });
}

function canUseOwnSupportContacts(actor: VerifiedActor): boolean {
  return canAccess(actor, PERMISSIONS.PATIENT_SUPPORT_CONTACT, {
    patientUserId: actor.userId,
  });
}

function decryptSupportContactRow(
  row: SupportContactRow,
  key: Buffer
): SupportContactContent | null {
  let canonical: string;
  try {
    canonical = decryptClinicalText(
      {
        iv: row.contentIv,
        authTag: row.contentAuthTag,
        ciphertext: row.contentCiphertext,
      },
      { key, aad: contactAad(row.id) }
    );
  } catch {
    return null;
  }
  return parseSupportContactCanonicalContent(canonical);
}

function toDto(row: SupportContactRow, contact: SupportContactContent): PatientSupportContactDto {
  return {
    id: row.id,
    contact,
    consentVersion: row.consentVersion,
    consentGrantedAt: row.consentGrantedAt.toISOString(),
    revokedAt: row.revokedAt ? row.revokedAt.toISOString() : null,
    version: row.version,
    createdAt: row.createdAt.toISOString(),
  };
}

/**
 * Lista os contatos de apoio do próprio titular (ativos e revogados), decifrados
 * em memória. Falha fechado sem chave ou com envelope divergente.
 */
export async function listOwnSupportContacts(
  actor: VerifiedActor
): Promise<SupportContactResult<PatientSupportContactDto[]>> {
  if (!canUseOwnSupportContacts(actor)) return { ok: false, code: "FORBIDDEN" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!patient) return { ok: false, code: "FORBIDDEN" };

  const rows = await prisma.patientSupportContact.findMany({
    where: { patientId: patient.id },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 50,
    select: SUPPORT_CONTACT_SELECT,
  });

  const items: PatientSupportContactDto[] = [];
  for (const row of rows) {
    const contact = decryptSupportContactRow(row, keyRing.key);
    if (!contact) return { ok: false, code: "INTEGRITY_MISMATCH" };
    items.push(toDto(row, contact));
  }

  return { ok: true, data: items };
}

/**
 * Registra um contato de apoio do próprio titular, exigindo o consentimento
 * explícito do texto vigente. Limita a quantidade de contatos ativos.
 */
export async function createOwnSupportContact(
  actor: VerifiedActor,
  input: { content: unknown; consentAccepted: boolean }
): Promise<SupportContactResult<PatientSupportContactDto>> {
  if (!canUseOwnSupportContacts(actor)) return { ok: false, code: "FORBIDDEN" };
  if (input?.consentAccepted !== true) return { ok: false, code: "CONSENT_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const canonicalResult = canonicalizeSupportContactContent(input?.content);
  if (!canonicalResult.ok) return { ok: false, code: canonicalResult.code };

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!patient) return { ok: false, code: "FORBIDDEN" };

  const activeCount = await prisma.patientSupportContact.count({
    where: { patientId: patient.id, revokedAt: null },
  });
  if (activeCount >= SUPPORT_CONTACT_MAX_ACTIVE) {
    return { ok: false, code: "MAX_ACTIVE" };
  }

  const contactId = randomUUID();
  const envelope = encryptClinicalText(canonicalResult.canonical, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad: contactAad(contactId),
  });
  const now = new Date();

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.patientSupportContact.create({
        data: {
          id: contactId,
          patientId: patient.id,
          contentCiphertext: envelope.ciphertext,
          contentIv: envelope.iv,
          contentAuthTag: envelope.authTag,
          contentKeyVersion: envelope.keyVersion,
          consentVersion: SUPPORT_CONTACT_CONSENT_VERSION,
          consentGrantedAt: now,
          createdByUserId: actor.userId,
          updatedAt: now,
        },
        select: SUPPORT_CONTACT_SELECT,
      });

      await recordAuditEvent(tx, {
        action: "SUPPORT_CONTACT_CREATED",
        outcome: "ALLOWED",
        source: "PATIENT_SUPPORT_CONTACTS_API",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "PatientSupportContact",
        resourceId: contactId,
      });

      return row;
    });

    return { ok: true, data: toDto(created, canonicalResult.normalized) };
  } catch {
    return { ok: false, code: "INTEGRITY_MISMATCH" };
  }
}

/**
 * Revoga (sem excluir) um contato de apoio do próprio titular, com versão otimista.
 * Revogar de novo é idempotente; versão divergente responde `VERSION_CONFLICT`.
 */
export async function revokeOwnSupportContact(
  actor: VerifiedActor,
  input: { contactId: string; version: number }
): Promise<SupportContactResult<PatientSupportContactRevokedDto>> {
  if (!canUseOwnSupportContacts(actor)) return { ok: false, code: "FORBIDDEN" };

  const contactId = typeof input?.contactId === "string" ? input.contactId.trim() : "";
  if (!UUID_PATTERN.test(contactId)) return { ok: false, code: "NOT_FOUND" };

  const expectedVersion = input?.version;
  if (!Number.isInteger(expectedVersion) || expectedVersion < 1) {
    return { ok: false, code: "VERSION_CONFLICT" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });
  if (!patient) return { ok: false, code: "FORBIDDEN" };

  const row = await prisma.patientSupportContact.findFirst({
    where: { id: contactId, patientId: patient.id },
    select: { id: true, version: true, revokedAt: true },
  });
  if (!row) {
    await recordAuditEvent(prisma, {
      action: "SUPPORT_CONTACT_REVOKE_DENIED",
      outcome: "DENIED",
      source: "PATIENT_SUPPORT_CONTACTS_API",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "PatientSupportContact",
      resourceId: contactId,
    });
    return { ok: false, code: "NOT_FOUND" };
  }

  if (row.revokedAt) {
    return {
      ok: true,
      data: { id: row.id, revokedAt: row.revokedAt.toISOString(), version: row.version },
    };
  }
  if (row.version !== expectedVersion) return { ok: false, code: "VERSION_CONFLICT" };

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.patientSupportContact.updateMany({
      where: { id: row.id, patientId: patient.id, version: expectedVersion, revokedAt: null },
      data: {
        revokedAt: now,
        revokedByUserId: actor.userId,
        updatedAt: now,
        version: { increment: 1 },
      },
    });
    if (result.count !== 1) return false;

    await recordAuditEvent(tx, {
      action: "SUPPORT_CONTACT_REVOKED",
      outcome: "ALLOWED",
      source: "PATIENT_SUPPORT_CONTACTS_API",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "PatientSupportContact",
      resourceId: row.id,
    });

    return true;
  });

  if (!updated) return { ok: false, code: "VERSION_CONFLICT" };

  return {
    ok: true,
    data: { id: row.id, revokedAt: now.toISOString(), version: expectedVersion + 1 },
  };
}

/**
 * Lê os contatos ativos de um paciente para uso clínico (resumo e cópia integral).
 * NÃO verifica permissão sozinha: só deve ser chamada por `summary-store.ts` e
 * `record-export.ts`, que já exigem `clinical.read` (exclusivo de `DOCTOR`) e sessão
 * fresca do Gate G4-A. Falha fechado sem chave ou com envelope divergente.
 */
export async function loadActiveSupportContactsForClinicalView(
  patientId: string
): Promise<
  | { ok: true; contacts: SupportContactView[] }
  | { ok: false; code: "ENCRYPTION_UNAVAILABLE" | "INTEGRITY_MISMATCH" }
> {
  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const prisma = getPrisma();
  const rows = await prisma.patientSupportContact.findMany({
    where: { patientId, revokedAt: null },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: 50,
    select: SUPPORT_CONTACT_SELECT,
  });

  const contacts: SupportContactView[] = [];
  for (const row of rows) {
    const contact = decryptSupportContactRow(row, keyRing.key);
    if (!contact) return { ok: false, code: "INTEGRITY_MISMATCH" };
    contacts.push(contact);
  }

  return { ok: true, contacts };
}
