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
  canonicalizeClinicalSummaryContent,
  parseClinicalSummaryCanonicalContent,
} from "@/modules/clinical/summary-content.mjs";
import { isClinicalStepUpFresh } from "@/modules/clinical/step-up.mjs";
import {
  loadActiveSupportContactsForClinicalView,
  type SupportContactView,
} from "@/modules/clinical/support-contacts-store";

/**
 * Resumo clínico longitudinal do paciente (Fase 6A — PEP) — domínio/persistência.
 *
 * - Acesso exclusivo de `ROLES.DOCTOR` via `clinical.read` / `clinical.write`.
 * - Campos clínicos existem apenas como envelope AES-256-GCM; a chave vem do ambiente
 *   e a ausência dela falha fechado (`ENCRYPTION_UNAVAILABLE`).
 * - Ler e salvar exigem sessão "fresca" (Gate G4-A, janela de 15 minutos).
 * - A versão otimista protege contra sobrescrita: `version: 0` representa um resumo ainda
 *   inexistente (criação); a atualização exige a versão corrente e falha com
 *   `VERSION_CONFLICT` quando outra sessão salvou antes.
 * - Auditoria registra apenas ação, ator, titular, tipo e UUID — nunca texto clínico.
 * - Nenhum `patientId` de titularidade vem do cliente como autoridade clínica: o paciente é
 *   conferido no banco e o ator precisa ser o médico responsável.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClinicalSummaryResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "PATIENT_NOT_FOUND"
        | "STEP_UP_REQUIRED"
        | "ENCRYPTION_UNAVAILABLE"
        | "VERSION_CONFLICT"
        | "INTEGRITY_MISMATCH"
        | "CONTENT_INVALID"
        | "CONTENT_UNKNOWN_FIELD"
        | "CONTENT_FIELD_INVALID"
        | "CONTENT_EMPTY";
    };

export interface PatientClinicalSummaryDto {
  exists: boolean;
  version: number;
  updatedAt: string | null;
  content: Record<string, string> | null;
  /** Contatos de apoio ativos informados pelo próprio paciente (consentimento revogável). */
  supportContacts: SupportContactView[];
}

export interface PatientClinicalSummarySavedDto {
  version: number;
  updatedAt: string;
}

function isDoctor(actor: VerifiedActor): boolean {
  return (
    canAccess(actor, PERMISSIONS.CLINICAL_READ) &&
    canAccess(actor, PERMISSIONS.CLINICAL_WRITE)
  );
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

/**
 * Abre o resumo clínico do paciente para o médico responsável.
 * Sem resumo registrado retorna `exists: false` e `version: 0` (pronto para criação).
 */
export async function openPatientClinicalSummary(
  actor: VerifiedActor,
  input: { patientId: string }
): Promise<ClinicalSummaryResult<PatientClinicalSummaryDto>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "NOT_FOUND" };

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, userId: true },
  });
  if (!patient) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const row = await prisma.patientClinicalSummary.findUnique({
    where: { patientId: patient.id },
    select: {
      id: true,
      version: true,
      updatedAt: true,
      contentCiphertext: true,
      contentIv: true,
      contentAuthTag: true,
    },
  });

  const contactsResult = await loadActiveSupportContactsForClinicalView(patient.id);
  if (!contactsResult.ok) return { ok: false, code: contactsResult.code };

  let dto: PatientClinicalSummaryDto;
  if (!row) {
    dto = {
      exists: false,
      version: 0,
      updatedAt: null,
      content: null,
      supportContacts: contactsResult.contacts,
    };
  } else {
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
          { key: keyRing.key, aad: summaryAad(row.id) }
        );
      } catch {
        return { ok: false, code: "INTEGRITY_MISMATCH" };
      }
      content = parseClinicalSummaryCanonicalContent(canonical);
      if (!content) return { ok: false, code: "INTEGRITY_MISMATCH" };
    }

    dto = {
      exists: true,
      version: row.version,
      updatedAt: row.updatedAt.toISOString(),
      content,
      supportContacts: contactsResult.contacts,
    };
  }

  await recordAuditEvent(prisma, {
    action: "CLINICAL_SUMMARY_OPENED",
    outcome: "ALLOWED",
    source: "CLINICAL_SUMMARY_API",
    actorUserId: actor.userId,
    subjectUserId: patient.userId,
    resourceType: "PatientClinicalSummary",
    resourceId: row?.id ?? null,
  });

  return { ok: true, data: dto };
}

/**
 * Salva o resumo clínico com versão otimista.
 * `version: 0` cria o primeiro resumo; qualquer outro valor atualiza a versão corrente.
 */
export async function savePatientClinicalSummary(
  actor: VerifiedActor,
  input: { patientId: string; content: unknown; version: number }
): Promise<ClinicalSummaryResult<PatientClinicalSummarySavedDto>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "NOT_FOUND" };

  const expectedVersion = input?.version;
  if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
    return { ok: false, code: "VERSION_CONFLICT" };
  }

  const canonicalResult = canonicalizeClinicalSummaryContent(input?.content);
  if (!canonicalResult.ok) return { ok: false, code: canonicalResult.code };

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: { id: true, userId: true },
  });
  if (!patient) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const existing = await prisma.patientClinicalSummary.findUnique({
    where: { patientId: patient.id },
    select: { id: true, version: true },
  });

  const now = new Date();

  if (expectedVersion === 0) {
    if (existing) return { ok: false, code: "VERSION_CONFLICT" };

    const summaryId = randomUUID();
    const envelope = encryptClinicalText(canonicalResult.canonical, {
      key: keyRing.key,
      keyVersion: keyRing.keyVersion,
      aad: summaryAad(summaryId),
    });

    try {
      await prisma.$transaction(async (tx) => {
        await tx.patientClinicalSummary.create({
          data: {
            id: summaryId,
            patientId: patient.id,
            contentCiphertext: envelope.ciphertext,
            contentIv: envelope.iv,
            contentAuthTag: envelope.authTag,
            contentKeyVersion: envelope.keyVersion,
            version: 1,
            updatedByUserId: actor.userId,
            updatedAt: now,
          },
          select: { id: true },
        });

        await recordAuditEvent(tx, {
          action: "CLINICAL_SUMMARY_UPDATED",
          outcome: "ALLOWED",
          source: "CLINICAL_SUMMARY_API",
          actorUserId: actor.userId,
          subjectUserId: patient.userId,
          resourceType: "PatientClinicalSummary",
          resourceId: summaryId,
        });
      });
    } catch {
      // Criação concorrente (unique por patientId) ou falha de integridade: nunca sobrescreve.
      return { ok: false, code: "VERSION_CONFLICT" };
    }

    return { ok: true, data: { version: 1, updatedAt: now.toISOString() } };
  }

  if (!existing) return { ok: false, code: "VERSION_CONFLICT" };
  if (existing.version !== expectedVersion) return { ok: false, code: "VERSION_CONFLICT" };

  const envelope = encryptClinicalText(canonicalResult.canonical, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad: summaryAad(existing.id),
  });

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.patientClinicalSummary.updateMany({
      where: { id: existing.id, patientId: patient.id, version: expectedVersion },
      data: {
        contentCiphertext: envelope.ciphertext,
        contentIv: envelope.iv,
        contentAuthTag: envelope.authTag,
        contentKeyVersion: envelope.keyVersion,
        updatedByUserId: actor.userId,
        updatedAt: now,
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) return false;

    await recordAuditEvent(tx, {
      action: "CLINICAL_SUMMARY_UPDATED",
      outcome: "ALLOWED",
      source: "CLINICAL_SUMMARY_API",
      actorUserId: actor.userId,
      subjectUserId: patient.userId,
      resourceType: "PatientClinicalSummary",
      resourceId: existing.id,
    });

    return true;
  });

  if (!updated) return { ok: false, code: "VERSION_CONFLICT" };

  return { ok: true, data: { version: expectedVersion + 1, updatedAt: now.toISOString() } };
}
