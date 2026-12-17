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
