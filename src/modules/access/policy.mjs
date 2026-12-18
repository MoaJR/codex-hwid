export const ROLES = Object.freeze({
  DOCTOR: "DOCTOR",
  ADMIN: "ADMIN",
  SECRETARY: "SECRETARY",
  PATIENT: "PATIENT",
});

const VALID_ROLES = new Set(Object.values(ROLES));

export const PERMISSIONS = Object.freeze({
  PANEL_ACCESS: "panel.access",
  PROFESSIONAL_PANEL: "professional.panel",
  PATIENT_PORTAL: "patient.portal",
  ACCOUNT_SELF: "account.self",
  CONTENT_WRITE: "content.write",
  CONTENT_PUBLISH: "content.publish",
  SETTINGS_MANAGE: "settings.manage",
  APPOINTMENT_READ: "appointment.read",
  APPOINTMENT_WRITE: "appointment.write",
  APPOINTMENT_REQUEST: "appointment.request",
  APPOINTMENT_REQUEST_CANCEL: "appointment.request.cancel",
  APPOINTMENT_CANCEL: "appointment.cancel",
  CLINICAL_READ: "clinical.read",
  CLINICAL_WRITE: "clinical.write",
  PATIENT_DOCUMENT: "patient.document",
  PATIENT_SUPPORT_CONTACT: "patient.support-contact",
});

/**
 * Normalizes and validates persisted role names. Unknown values are discarded.
 * @param {unknown} roles
 * @returns {string[]}
 */
export function normalizeRoles(roles) {
  if (!Array.isArray(roles)) return [];
  const unique = new Set();
  for (const r of roles) {
    if (typeof r === "string" && VALID_ROLES.has(r)) {
      unique.add(r);
    }
  }
  return Array.from(unique);
}

/**
 * Pure, deny-by-default authorization policy.
 * Never infers permissions from email, display name, or "owner" shortcuts.
 *
 * @param {{ userId?: string | null, roles?: unknown } | null | undefined} actor
 * @param {string} permission
 * @param {{
 *   targetUserId?: string,
 *   patientUserId?: string,
 *   doctorUserId?: string,
 *   clinicOperation?: boolean
 * }} [scope]
 * @returns {{ allowed: boolean, reason: string }}
 */
export function evaluateAccess(actor, permission, scope = {}) {
  if (!actor || typeof actor.userId !== "string" || actor.userId.trim().length === 0) {
    return { allowed: false, reason: "UNAUTHENTICATED" };
  }

  const roles = normalizeRoles(actor.roles);
  if (roles.length === 0) {
    return { allowed: false, reason: "NO_ROLES" };
  }

  const hasRole = (role) => roles.includes(role);
  const isStaff = hasRole(ROLES.DOCTOR) || hasRole(ROLES.ADMIN) || hasRole(ROLES.SECRETARY);

  switch (permission) {
    case PERMISSIONS.PANEL_ACCESS:
      return { allowed: true, reason: "ROLE_GRANTED" };

    case PERMISSIONS.PROFESSIONAL_PANEL:
      return isStaff
        ? { allowed: true, reason: "PROFESSIONAL_ROLE" }
        : { allowed: false, reason: "PROFESSIONAL_ROLE_REQUIRED" };

    case PERMISSIONS.PATIENT_PORTAL: {
      if (!hasRole(ROLES.PATIENT) || isStaff) {
        return { allowed: false, reason: "PATIENT_PORTAL_ISOLATED" };
      }
      if (scope.patientUserId && scope.patientUserId !== actor.userId) {
        return { allowed: false, reason: "SUBJECT_MISMATCH" };
      }
      return { allowed: true, reason: "PATIENT_SELF" };
    }

    case PERMISSIONS.ACCOUNT_SELF: {
      if (scope.targetUserId && scope.targetUserId !== actor.userId) {
        return { allowed: false, reason: "SUBJECT_MISMATCH" };
      }
      return { allowed: true, reason: "ACCOUNT_OWNER" };
    }

    case PERMISSIONS.CONTENT_WRITE:
      return hasRole(ROLES.DOCTOR) || hasRole(ROLES.ADMIN)
        ? { allowed: true, reason: "EDITORIAL_GRANT" }
        : { allowed: false, reason: "EDITORIAL_DENIED" };

    case PERMISSIONS.CONTENT_PUBLISH:
      return hasRole(ROLES.DOCTOR)
        ? { allowed: true, reason: "CLINICAL_PUBLISHER" }
        : { allowed: false, reason: "DOCTOR_REQUIRED_FOR_PUBLISH" };

    case PERMISSIONS.SETTINGS_MANAGE:
      return hasRole(ROLES.ADMIN)
        ? { allowed: true, reason: "ADMIN_GRANT" }
        : { allowed: false, reason: "ADMIN_REQUIRED" };

    case PERMISSIONS.APPOINTMENT_WRITE: {
      if (hasRole(ROLES.DOCTOR)) {
        if (scope.doctorUserId && scope.doctorUserId !== actor.userId) {
          return { allowed: false, reason: "DOCTOR_SCOPE_MISMATCH" };
        }
        return { allowed: true, reason: "DOCTOR_SCHEDULE" };
      }
      if (hasRole(ROLES.SECRETARY)) {
        return scope.clinicOperation === false
          ? { allowed: false, reason: "CLINIC_SCOPE_REQUIRED" }
          : { allowed: true, reason: "SECRETARY_SCHEDULE" };
      }
      return { allowed: false, reason: "SCHEDULE_WRITE_DENIED" };
    }

    case PERMISSIONS.APPOINTMENT_READ: {
      if (hasRole(ROLES.DOCTOR)) {
        if (!scope.doctorUserId || scope.doctorUserId === actor.userId) {
          return { allowed: true, reason: "DOCTOR_SCHEDULE_READ" };
        }
      }
      if (hasRole(ROLES.SECRETARY) && scope.clinicOperation === true) {
        return { allowed: true, reason: "SECRETARY_SCHEDULE_READ" };
      }
      if (
        hasRole(ROLES.PATIENT) &&
        typeof scope.patientUserId === "string" &&
        scope.patientUserId === actor.userId
      ) {
        return { allowed: true, reason: "PATIENT_OWN_SCHEDULE_READ" };
      }
      return { allowed: false, reason: "SCHEDULE_READ_DENIED" };
    }

    case PERMISSIONS.APPOINTMENT_REQUEST:
    case PERMISSIONS.APPOINTMENT_REQUEST_CANCEL:
    case PERMISSIONS.APPOINTMENT_CANCEL: {
      if (!hasRole(ROLES.PATIENT) || isStaff) {
        return { allowed: false, reason: "PATIENT_ROLE_REQUIRED" };
      }
      if (typeof scope.patientUserId !== "string" || scope.patientUserId !== actor.userId) {
        return { allowed: false, reason: "PATIENT_OWNERSHIP_REQUIRED" };
      }
      return { allowed: true, reason: "PATIENT_OWN_ACTION" };
    }

    // Escopo clínico (Fases 6A/6C, Gates G1–G4 liberados em 17/12/2026):
    // exclusivo de DOCTOR. Nunca é herdado por ADMIN isolado, SECRETARY ou PATIENT.
    case PERMISSIONS.CLINICAL_READ:
    case PERMISSIONS.CLINICAL_WRITE:
      return hasRole(ROLES.DOCTOR)
        ? { allowed: true, reason: "DOCTOR_CLINICAL_SCOPE" }
        : { allowed: false, reason: "DOCTOR_REQUIRED" };

    // Documentos do próprio paciente (Fase 6C): somente PATIENT, nunca equipe,
    // e somente quando o titular derivado no servidor coincide com o ator.
    case PERMISSIONS.PATIENT_DOCUMENT: {
      if (!hasRole(ROLES.PATIENT) || isStaff) {
        return { allowed: false, reason: "PATIENT_ROLE_REQUIRED" };
      }
      if (typeof scope.patientUserId !== "string" || scope.patientUserId !== actor.userId) {
        return { allowed: false, reason: "PATIENT_OWNERSHIP_REQUIRED" };
      }
      return { allowed: true, reason: "PATIENT_OWN_DOCUMENT_ACTION" };
    }

    // Contatos de apoio do próprio paciente (Fase 6A, consentimento do titular):
    // somente PATIENT, nunca equipe, e somente com titularidade derivada do servidor.
    case PERMISSIONS.PATIENT_SUPPORT_CONTACT: {
      if (!hasRole(ROLES.PATIENT) || isStaff) {
        return { allowed: false, reason: "PATIENT_ROLE_REQUIRED" };
      }
      if (typeof scope.patientUserId !== "string" || scope.patientUserId !== actor.userId) {
        return { allowed: false, reason: "PATIENT_OWNERSHIP_REQUIRED" };
      }
      return { allowed: true, reason: "PATIENT_OWN_SUPPORT_CONTACT_ACTION" };
    }

    default:
      return { allowed: false, reason: "UNKNOWN_PERMISSION" };
  }
}

export function canAccess(actor, permission, scope = {}) {
  return evaluateAccess(actor, permission, scope).allowed;
}
