import "server-only";
import { redirect } from "next/navigation";
import { getVerifiedActor, type VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";

/**
 * Requires an authenticated user with at least one valid persisted role.
 */
export async function requirePanelPage(): Promise<VerifiedActor> {
  const actor = await getVerifiedActor();
  if (!actor || !canAccess(actor, PERMISSIONS.PANEL_ACCESS)) {
    redirect("/login");
  }
  return actor;
}

/**
 * Requires self-account access for /painel/conta.
 */
export async function requireAccountPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (!canAccess(actor, PERMISSIONS.ACCOUNT_SELF, { targetUserId: actor.userId })) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires a specific permission; returns to /painel without revealing protected modules.
 */
export async function requirePermissionPage(
  permission: string,
  scope?: Record<string, unknown>
): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (!canAccess(actor, permission, scope)) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires operational schedule write access (DOCTOR on own schedule or SECRETARY on single clinic).
 * Isolated ADMIN and PATIENT return to /painel.
 */
export async function requireSchedulingPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  const isDoctor = actor.roles.includes(ROLES.DOCTOR);
  const allowed = isDoctor
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  if (!allowed) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires operational patient-directory access (DOCTOR on own schedule or SECRETARY on the
 * single clinic). Isolated ADMIN and PATIENT return to /painel. The directory never exposes
 * clinical content: `clinical.read` remains exclusive to DOCTOR on its own routes.
 */
export async function requirePatientDirectoryPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  const isDoctor = actor.roles.includes(ROLES.DOCTOR);
  const allowed = isDoctor
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  if (!allowed) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires the private document vault permission for the own titular.
 * Staff accounts (and any non-patient role) return to /painel without revealing the module.
 */
export async function requirePatientDocumentPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (!canAccess(actor, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: actor.userId })) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires the support-contact permission for the own titular (Fase 6A).
 * Staff accounts (and any non-patient role) return to /painel without revealing the module.
 */
export async function requirePatientSupportContactPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (!canAccess(actor, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: actor.userId })) {
    redirect("/painel");
  }
  return actor;
}

/**
 * Requires isolated PATIENT portal ownership (Patient.userId === actor.userId).
 * Staff accounts return to /painel.
 */
export async function requirePatientPage(): Promise<VerifiedActor> {
  const actor = await requirePanelPage();
  if (
    !canAccess(actor, PERMISSIONS.PATIENT_PORTAL, { patientUserId: actor.userId }) ||
    !canAccess(actor, PERMISSIONS.APPOINTMENT_READ, { patientUserId: actor.userId })
  ) {
    redirect("/painel");
  }
  return actor;
}
