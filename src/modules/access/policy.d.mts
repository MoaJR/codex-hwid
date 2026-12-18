export type RoleName = "DOCTOR" | "ADMIN" | "SECRETARY" | "PATIENT";

export const ROLES: Readonly<{
  DOCTOR: "DOCTOR";
  ADMIN: "ADMIN";
  SECRETARY: "SECRETARY";
  PATIENT: "PATIENT";
}>;

export const PERMISSIONS: Readonly<{
  PANEL_ACCESS: "panel.access";
  PROFESSIONAL_PANEL: "professional.panel";
  PATIENT_PORTAL: "patient.portal";
  ACCOUNT_SELF: "account.self";
  CONTENT_WRITE: "content.write";
  CONTENT_PUBLISH: "content.publish";
  SETTINGS_MANAGE: "settings.manage";
  APPOINTMENT_READ: "appointment.read";
  APPOINTMENT_WRITE: "appointment.write";
  APPOINTMENT_REQUEST: "appointment.request";
  APPOINTMENT_REQUEST_CANCEL: "appointment.request.cancel";
  APPOINTMENT_CANCEL: "appointment.cancel";
  CLINICAL_READ: "clinical.read";
  CLINICAL_WRITE: "clinical.write";
  PATIENT_DOCUMENT: "patient.document";
  PATIENT_SUPPORT_CONTACT: "patient.support-contact";
}>;

export interface AccessScope {
  targetUserId?: string;
  patientUserId?: string;
  doctorUserId?: string;
  clinicOperation?: boolean;
}

export function normalizeRoles(roles: unknown): RoleName[];

export function evaluateAccess(
  actor: { userId?: string | null; roles?: unknown } | null | undefined,
  permission: string,
  scope?: AccessScope
): { allowed: boolean; reason: string };

export function canAccess(
  actor: { userId?: string | null; roles?: unknown } | null | undefined,
  permission: string,
  scope?: AccessScope
): boolean;
