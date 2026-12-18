import "server-only";
import { getPrisma } from "@/server/db/client";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import type { VerifiedActor } from "@/server/auth/session";

/**
 * Leitura mínima de pacientes para a interface do prontuário (Fase 6A).
 * Exclusiva de `ROLES.DOCTOR` via `clinical.read`; projeta apenas identificador e nome
 * para o seletor, sem qualquer dado clínico, contato ou histórico.
 */

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ClinicalPatientOption {
  id: string;
  name: string;
}

function isClinicalReader(actor: VerifiedActor): boolean {
  return (
    canAccess(actor, PERMISSIONS.CLINICAL_READ) && canAccess(actor, PERMISSIONS.CLINICAL_WRITE)
  );
}

export async function listClinicalPatientOptions(
  actor: VerifiedActor
): Promise<
  { ok: true; patients: ClinicalPatientOption[] } | { ok: false; code: "FORBIDDEN" | "UNAVAILABLE" }
> {
  if (!isClinicalReader(actor)) return { ok: false, code: "FORBIDDEN" };

  try {
    const prisma = getPrisma();
    const rows = await prisma.patient.findMany({
      select: { id: true, user: { select: { name: true } } },
      orderBy: { user: { name: "asc" } },
      take: 300,
    });
    return {
      ok: true,
      patients: rows.map((row) => ({ id: row.id, name: row.user.name })),
    };
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }
}

export async function getClinicalPatientOption(
  actor: VerifiedActor,
  patientId: string
): Promise<
  | { ok: true; patient: ClinicalPatientOption }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "UNAVAILABLE" }
> {
  if (!isClinicalReader(actor)) return { ok: false, code: "FORBIDDEN" };

  const cleanId = typeof patientId === "string" ? patientId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };

  try {
    const prisma = getPrisma();
    const row = await prisma.patient.findUnique({
      where: { id: cleanId },
      select: { id: true, user: { select: { name: true } } },
    });
    if (!row) return { ok: false, code: "NOT_FOUND" };
    return { ok: true, patient: { id: row.id, name: row.user.name } };
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }
}

export interface ClinicalAppointmentOption {
  id: string;
  startsAt: string;
}

/**
 * Confere se a consulta informada existe, pertence ao paciente selecionado e ao médico
 * da sessão. Usado apenas para o atalho contextual da agenda; nunca expõe dados de
 * outro paciente e não retorna conteúdo clínico.
 */
export async function getClinicalAppointmentOption(
  actor: VerifiedActor,
  input: { patientId: string; appointmentId: string }
): Promise<
  | { ok: true; appointment: ClinicalAppointmentOption }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "UNAVAILABLE" }
> {
  if (!isClinicalReader(actor)) return { ok: false, code: "FORBIDDEN" };

  const cleanPatientId = typeof input?.patientId === "string" ? input.patientId.trim() : "";
  const cleanAppointmentId =
    typeof input?.appointmentId === "string" ? input.appointmentId.trim() : "";
  if (!UUID_PATTERN.test(cleanPatientId) || !UUID_PATTERN.test(cleanAppointmentId)) {
    return { ok: false, code: "NOT_FOUND" };
  }

  try {
    const prisma = getPrisma();
    const doctor = await prisma.doctor.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    });
    if (!doctor) return { ok: false, code: "FORBIDDEN" };

    const row = await prisma.appointment.findFirst({
      where: {
        id: cleanAppointmentId,
        patientId: cleanPatientId,
        doctorId: doctor.id,
      },
      select: { id: true, startsAt: true },
    });
    if (!row) return { ok: false, code: "NOT_FOUND" };

    return { ok: true, appointment: { id: row.id, startsAt: row.startsAt.toISOString() } };
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }
}
