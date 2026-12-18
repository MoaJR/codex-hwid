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
  sha256Hex,
} from "@/modules/clinical/crypto.mjs";
import {
  canonicalizeClinicalEncounterContent,
  normalizeClinicalAddendumText,
  parseClinicalEncounterCanonicalContent,
} from "@/modules/clinical/encounter-content.mjs";
import { isClinicalStepUpFresh } from "@/modules/clinical/step-up.mjs";

/**
 * Prontuário Eletrônico Psiquiátrico (Fase 6A) — camada de domínio/persistência.
 *
 * - Acesso exclusivo de `ROLES.DOCTOR` via `clinical.read` / `clinical.write`.
 * - Campos narrativos existem apenas como envelope AES-256-GCM; a chave vem do ambiente.
 * - `contentSha256` cobre o conteúdo canônico (ordem fixa de campos) e é reverificado na leitura.
 * - `FINALIZED` é imutável: não há função de edição nem de exclusão; retificações são adendos.
 * - Abrir prontuário, salvar, finalizar e adendar exigem sessão "fresca" (Gate G4-A).
 * - Auditoria registra apenas ação, ator, titular, tipo e UUID — nunca texto clínico.
 * - Nenhum `patientId` ou `doctorId` vem do cliente como autoridade: o médico é
 *   resolvido pela sessão (`Doctor.userId`) e o paciente é validado no banco.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ClinicalEncounterResult<T> =
  | { ok: true; data: T; reused?: boolean }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "NOT_FOUND"
        | "STEP_UP_REQUIRED"
        | "ENCRYPTION_UNAVAILABLE"
        | "PATIENT_NOT_FOUND"
        | "VERSION_CONFLICT"
        | "IMMUTABLE_ENCOUNTER"
        | "NOT_FINALIZED"
        | "CONTENT_INVALID"
        | "CONTENT_UNKNOWN_FIELD"
        | "CONTENT_FIELD_INVALID"
        | "CONTENT_EMPTY"
        | "ADDENDUM_INVALID"
        | "INTEGRITY_MISMATCH"
        | "APPOINTMENT_NOT_FOUND"
        | "APPOINTMENT_CONFLICT";
    };

function isDoctor(actor: VerifiedActor): boolean {
  return (
    canAccess(actor, PERMISSIONS.CLINICAL_READ) &&
    canAccess(actor, PERMISSIONS.CLINICAL_WRITE)
  );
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

export interface ClinicalEncounterDto {
  id: string;
  patientId: string;
  appointmentId: string | null;
  status: "IN_PROGRESS" | "FINALIZED";
  version: number;
  finalizedAt: string | null;
  createdAt: string;
}

export interface ClinicalEncounterDetailDto extends ClinicalEncounterDto {
  content: Record<string, string> | null;
  addendums: Array<{ id: string; createdAt: string; text: string }>;
}

const ENCOUNTER_DTO_SELECT = {
  id: true,
  patientId: true,
  appointmentId: true,
  status: true,
  version: true,
  finalizedAt: true,
  createdAt: true,
} as const;

function toEncounterDto(row: {
  id: string;
  patientId: string;
  appointmentId: string | null;
  status: "IN_PROGRESS" | "FINALIZED";
  version: number;
  finalizedAt: Date | null;
  createdAt: Date;
}): ClinicalEncounterDto {
  return {
    id: row.id,
    patientId: row.patientId,
    appointmentId: row.appointmentId,
    status: row.status,
    version: row.version,
    finalizedAt: row.finalizedAt ? row.finalizedAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createClinicalEncounter(
  actor: VerifiedActor,
  input: { patientId: string; appointmentId?: string | null }
): Promise<ClinicalEncounterResult<ClinicalEncounterDto>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const rawAppointmentId =
    typeof input?.appointmentId === "string" ? input.appointmentId.trim() : "";
  let appointmentId: string | null = null;
  if (rawAppointmentId.length > 0) {
    if (!UUID_PATTERN.test(rawAppointmentId)) return { ok: false, code: "APPOINTMENT_NOT_FOUND" };
    appointmentId = rawAppointmentId;
  }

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

    // Vínculo idempotente: uma consulta nunca gera dois prontuários.
    const linked = await prisma.clinicalEncounter.findUnique({
      where: { appointmentId: appointment.id },
      select: ENCOUNTER_DTO_SELECT,
    });
    if (linked) {
      if (linked.patientId !== patient.id) return { ok: false, code: "APPOINTMENT_NOT_FOUND" };
      return { ok: true, data: toEncounterDto(linked), reused: true };
    }
  }

  try {
    const created = await prisma.$transaction(async (tx) => {
      const row = await tx.clinicalEncounter.create({
        data: {
          patientId: patient.id,
          doctorId,
          appointmentId,
          status: "IN_PROGRESS",
        },
        select: ENCOUNTER_DTO_SELECT,
      });

      await recordAuditEvent(tx, {
        action: "CLINICAL_ENCOUNTER_CREATED",
        outcome: "ALLOWED",
        source: "CLINICAL_RECORD_API",
        actorUserId: actor.userId,
        subjectUserId: patient.userId,
        resourceType: "ClinicalEncounter",
        resourceId: row.id,
      });

      return row;
    });

    return { ok: true, data: toEncounterDto(created) };
  } catch (error) {
    if (!appointmentId) throw error;
    // Corrida no índice único por consulta: devolve o prontuário já vinculado.
    const raced = await prisma.clinicalEncounter.findUnique({
      where: { appointmentId },
      select: ENCOUNTER_DTO_SELECT,
    });
    if (raced && raced.patientId === patient.id) {
      return { ok: true, data: toEncounterDto(raced), reused: true };
    }
    return { ok: false, code: "APPOINTMENT_CONFLICT" };
  }
}

export async function listClinicalEncountersForPatient(
  actor: VerifiedActor,
  input: { patientId: string }
): Promise<ClinicalEncounterResult<ClinicalEncounterDto[]>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };

  const patientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  if (!UUID_PATTERN.test(patientId)) return { ok: false, code: "PATIENT_NOT_FOUND" };

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const rows = await prisma.clinicalEncounter.findMany({
    where: { patientId, doctorId },
    select: ENCOUNTER_DTO_SELECT,
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return { ok: true, data: rows.map(toEncounterDto) };
}


function encounterAad(encounterId: string): string {
  return buildClinicalEnvelopeAad({
    resourceType: "ClinicalEncounter",
    resourceId: encounterId,
    field: "narrative",
  });
}

export async function saveClinicalEncounterDraft(
  actor: VerifiedActor,
  encounterId: string,
  input: { content: unknown; version: number }
): Promise<ClinicalEncounterResult<{ id: string; version: number }>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const cleanId = typeof encounterId === "string" ? encounterId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };
  if (!Number.isInteger(input?.version) || input.version < 1) {
    return { ok: false, code: "VERSION_CONFLICT" };
  }

  const canonicalResult = canonicalizeClinicalEncounterContent(input?.content);
  if (!canonicalResult.ok) return { ok: false, code: canonicalResult.code };

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const existing = await prisma.clinicalEncounter.findFirst({
    where: { id: cleanId, doctorId },
    select: { id: true, status: true, version: true, patient: { select: { userId: true } } },
  });
  if (!existing) return { ok: false, code: "NOT_FOUND" };
  if (existing.status === "FINALIZED") return { ok: false, code: "IMMUTABLE_ENCOUNTER" };
  if (existing.version !== input.version) return { ok: false, code: "VERSION_CONFLICT" };

  const envelope = encryptClinicalText(canonicalResult.canonical, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad: encounterAad(cleanId),
  });
  const contentSha256 = sha256Hex(canonicalResult.canonical);

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.clinicalEncounter.updateMany({
      where: { id: cleanId, doctorId, version: input.version, status: "IN_PROGRESS" },
      data: {
        contentCiphertext: envelope.ciphertext,
        contentIv: envelope.iv,
        contentAuthTag: envelope.authTag,
        contentKeyVersion: envelope.keyVersion,
        contentSha256,
        version: { increment: 1 },
      },
    });

    if (result.count !== 1) return false;

    await recordAuditEvent(tx, {
      action: "CLINICAL_ENCOUNTER_UPDATED",
      outcome: "ALLOWED",
      source: "CLINICAL_RECORD_API",
      actorUserId: actor.userId,
      subjectUserId: existing.patient.userId,
      resourceType: "ClinicalEncounter",
      resourceId: cleanId,
    });

    return true;
  });

  if (!updated) return { ok: false, code: "VERSION_CONFLICT" };
  return { ok: true, data: { id: cleanId, version: input.version + 1 } };
}

export async function finalizeClinicalEncounter(
  actor: VerifiedActor,
  encounterId: string,
  input: { version: number }
): Promise<ClinicalEncounterResult<{ id: string; version: number; finalizedAt: string }>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const cleanId = typeof encounterId === "string" ? encounterId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };
  if (!Number.isInteger(input?.version) || input.version < 1) {
    return { ok: false, code: "VERSION_CONFLICT" };
  }

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const existing = await prisma.clinicalEncounter.findFirst({
    where: { id: cleanId, doctorId },
    select: {
      id: true,
      status: true,
      version: true,
      contentCiphertext: true,
      contentSha256: true,
      patient: { select: { userId: true } },
    },
  });
  if (!existing) return { ok: false, code: "NOT_FOUND" };
  if (existing.status === "FINALIZED") return { ok: false, code: "IMMUTABLE_ENCOUNTER" };
  if (existing.version !== input.version) return { ok: false, code: "VERSION_CONFLICT" };
  if (!existing.contentCiphertext || !existing.contentSha256) {
    return { ok: false, code: "CONTENT_EMPTY" };
  }

  const finalizedAt = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.clinicalEncounter.updateMany({
      where: { id: cleanId, doctorId, version: input.version, status: "IN_PROGRESS" },
      data: { status: "FINALIZED", finalizedAt, version: { increment: 1 } },
    });
    if (result.count !== 1) return false;

    await recordAuditEvent(tx, {
      action: "CLINICAL_ENCOUNTER_FINALIZED",
      outcome: "ALLOWED",
      source: "CLINICAL_RECORD_API",
      actorUserId: actor.userId,
      subjectUserId: existing.patient.userId,
      resourceType: "ClinicalEncounter",
      resourceId: cleanId,
    });
    return true;
  });

  if (!updated) return { ok: false, code: "VERSION_CONFLICT" };
  return {
    ok: true,
    data: { id: cleanId, version: input.version + 1, finalizedAt: finalizedAt.toISOString() },
  };
}


export async function addClinicalEncounterAddendum(
  actor: VerifiedActor,
  encounterId: string,
  input: { text: unknown }
): Promise<ClinicalEncounterResult<{ id: string; createdAt: string }>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const cleanId = typeof encounterId === "string" ? encounterId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };

  const text = normalizeClinicalAddendumText(input?.text);
  if (!text) return { ok: false, code: "ADDENDUM_INVALID" };

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const existing = await prisma.clinicalEncounter.findFirst({
    where: { id: cleanId, doctorId },
    select: { id: true, status: true, patient: { select: { userId: true } } },
  });
  if (!existing) return { ok: false, code: "NOT_FOUND" };
  if (existing.status !== "FINALIZED") return { ok: false, code: "NOT_FINALIZED" };

  const addendumId = randomUUID();
  const envelope = encryptClinicalText(text, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad: buildClinicalEnvelopeAad({
      resourceType: "ClinicalEncounterAddendum",
      resourceId: addendumId,
      field: "narrative",
    }),
  });
  const contentSha256 = sha256Hex(text);

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.clinicalEncounterAddendum.create({
      data: {
        id: addendumId,
        encounterId: cleanId,
        authorUserId: actor.userId,
        contentCiphertext: envelope.ciphertext,
        contentIv: envelope.iv,
        contentAuthTag: envelope.authTag,
        contentKeyVersion: envelope.keyVersion,
        contentSha256,
      },
      select: { id: true, createdAt: true },
    });

    await recordAuditEvent(tx, {
      action: "CLINICAL_ENCOUNTER_ADDENDUM_ADDED",
      outcome: "ALLOWED",
      source: "CLINICAL_RECORD_API",
      actorUserId: actor.userId,
      subjectUserId: existing.patient.userId,
      resourceType: "ClinicalEncounterAddendum",
      resourceId: row.id,
    });

    return row;
  });

  return { ok: true, data: { id: created.id, createdAt: created.createdAt.toISOString() } };
}


export async function openClinicalEncounter(
  actor: VerifiedActor,
  encounterId: string
): Promise<ClinicalEncounterResult<ClinicalEncounterDetailDto>> {
  if (!isDoctor(actor)) return { ok: false, code: "FORBIDDEN" };
  if (!(await hasFreshClinicalStepUp(actor))) return { ok: false, code: "STEP_UP_REQUIRED" };

  const keyRing = readClinicalEncryptionKey(process.env);
  if (!keyRing) return { ok: false, code: "ENCRYPTION_UNAVAILABLE" };

  const cleanId = typeof encounterId === "string" ? encounterId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };

  const doctorId = await resolveOwnDoctorId(actor);
  if (!doctorId) return { ok: false, code: "FORBIDDEN" };

  const prisma = getPrisma();
  const row = await prisma.clinicalEncounter.findFirst({
    where: { id: cleanId, doctorId },
    select: {
      id: true,
      patientId: true,
      appointmentId: true,
      status: true,
      version: true,
      finalizedAt: true,
      createdAt: true,
      contentCiphertext: true,
      contentIv: true,
      contentAuthTag: true,
      contentSha256: true,
      patient: { select: { userId: true } },
      addendums: {
        select: {
          id: true,
          contentCiphertext: true,
          contentIv: true,
          contentAuthTag: true,
          contentSha256: true,
          createdAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!row) return { ok: false, code: "NOT_FOUND" };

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
        { key: keyRing.key, aad: encounterAad(cleanId) }
      );
    } catch {
      return { ok: false, code: "INTEGRITY_MISMATCH" };
    }

    if (row.contentSha256 && sha256Hex(canonical) !== row.contentSha256) {
      return { ok: false, code: "INTEGRITY_MISMATCH" };
    }
    content = parseClinicalEncounterCanonicalContent(canonical);
    if (!content) return { ok: false, code: "INTEGRITY_MISMATCH" };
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
        {
          key: keyRing.key,
          aad: buildClinicalEnvelopeAad({
            resourceType: "ClinicalEncounterAddendum",
            resourceId: item.id,
            field: "narrative",
          }),
        }
      );
    } catch {
      return { ok: false, code: "INTEGRITY_MISMATCH" };
    }

    if (sha256Hex(text) !== item.contentSha256) {
      return { ok: false, code: "INTEGRITY_MISMATCH" };
    }
    addendums.push({ id: item.id, createdAt: item.createdAt.toISOString(), text });
  }

  await recordAuditEvent(prisma, {
    action: "CLINICAL_ENCOUNTER_OPENED",
    outcome: "ALLOWED",
    source: "CLINICAL_RECORD_API",
    actorUserId: actor.userId,
    subjectUserId: row.patient.userId,
    resourceType: "ClinicalEncounter",
    resourceId: row.id,
  });

  return {
    ok: true,
    data: {
      ...toEncounterDto(row),
      content,
      addendums,
    },
  };
}

