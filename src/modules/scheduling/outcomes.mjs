import { canAccess, PERMISSIONS } from "../access/policy.mjs";

export const APPOINTMENT_STATUSES = Object.freeze({
  CONFIRMED: "CONFIRMED",
  CANCELLED: "CANCELLED",
  COMPLETED: "COMPLETED",
  NO_SHOW: "NO_SHOW",
});

export const APPOINTMENT_OUTCOMES = Object.freeze({
  COMPLETED: "COMPLETED",
  NO_SHOW: "NO_SHOW",
});

export const STAFF_APPOINTMENT_STATUS_META = Object.freeze({
  CONFIRMED: Object.freeze({ label: "Confirmada", badgeClass: "status-success" }),
  COMPLETED: Object.freeze({ label: "Concluída", badgeClass: "status-info" }),
  NO_SHOW: Object.freeze({ label: "Não compareceu", badgeClass: "status-warning" }),
  CANCELLED: Object.freeze({ label: "Cancelada", badgeClass: "status-danger" }),
});

export const PATIENT_APPOINTMENT_STATUS_META = Object.freeze({
  CONFIRMED: Object.freeze({ label: "Confirmado", badgeClass: "status-success" }),
  COMPLETED: Object.freeze({ label: "Concluído", badgeClass: "status-info" }),
  NO_SHOW: Object.freeze({ label: "Não compareceu", badgeClass: "status-warning" }),
  CANCELLED: Object.freeze({ label: "Cancelado", badgeClass: "status-danger" }),
});

const VALID_OUTCOMES = new Set(Object.values(APPOINTMENT_OUTCOMES));

function toTimestampMs(value) {
  if (value instanceof Date) return value.getTime();
  if (typeof value === "number") return value;
  if (typeof value === "string") return new Date(value).getTime();
  return Number.NaN;
}

function normalizeSearchText(value) {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/**
 * Checks whether an appointment is eligible to receive an operational outcome
 * (`COMPLETED` or `NO_SHOW`): status must be `CONFIRMED` and `startsAt <= now`.
 *
 * @param {{ status?: string, startsAt?: Date | string } | null | undefined} appointment
 * @param {Date | string | number} [now]
 * @returns {boolean}
 */
export function canRecordAppointmentOutcome(appointment, now = new Date()) {
  if (!appointment || appointment.status !== APPOINTMENT_STATUSES.CONFIRMED) {
    return false;
  }
  const startsAtMs = toTimestampMs(appointment.startsAt);
  const nowMs = toTimestampMs(now);
  return Number.isFinite(startsAtMs) && Number.isFinite(nowMs) && startsAtMs <= nowMs;
}

/**
 * Pure operational outcome transition policy for staff (`DOCTOR` and `SECRETARY`).
 * Enforces RBAC, target status validity, optimistic concurrency (`version`),
 * current `CONFIRMED` status, and temporal eligibility (`startsAt <= now`).
 *
 * @param {{ userId?: string | null, roles?: unknown } | null | undefined} actor
 * @param {{
 *   status: string,
 *   version: number,
 *   startsAt: Date | string,
 *   doctorUserId?: string | null
 * } | null | undefined} appointment
 * @param {string} targetStatus
 * @param {number} expectedVersion
 * @param {Date | string | number} [now]
 */
export function evaluateAppointmentOutcomeTransition(
  actor,
  appointment,
  targetStatus,
  expectedVersion,
  now = new Date()
) {
  const scope = appointment?.doctorUserId
    ? { doctorUserId: appointment.doctorUserId, clinicOperation: true }
    : { clinicOperation: true };

  if (!canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, scope)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  if (!VALID_OUTCOMES.has(targetStatus)) {
    return { ok: false, code: "INVALID_TARGET_STATUS" };
  }

  if (!appointment) {
    return { ok: false, code: "NOT_FOUND" };
  }

  if (
    typeof expectedVersion !== "number" ||
    !Number.isInteger(expectedVersion) ||
    expectedVersion < 1 ||
    appointment.version !== expectedVersion
  ) {
    return { ok: false, code: "VERSION_CONFLICT" };
  }

  if (appointment.status !== APPOINTMENT_STATUSES.CONFIRMED) {
    return { ok: false, code: "INVALID_STATUS_TRANSITION" };
  }

  const startsAtMs = toTimestampMs(appointment.startsAt);
  const nowMs = toTimestampMs(now);
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(nowMs) || startsAtMs > nowMs) {
    return { ok: false, code: "APPOINTMENT_NOT_STARTED" };
  }

  return {
    ok: true,
    code: "ALLOWED",
    nextStatus: targetStatus,
    eventKind: targetStatus,
    auditAction:
      targetStatus === APPOINTMENT_OUTCOMES.COMPLETED
        ? "APPOINTMENT_COMPLETED"
        : "APPOINTMENT_NO_SHOW",
  };
}

/**
 * Counts appointments by status for filter labels and operational summary.
 * @param {ReadonlyArray<{ status: string }>} appointments
 */
export function summarizeAppointmentStatuses(appointments) {
  const counts = {
    total: 0,
    CONFIRMED: 0,
    COMPLETED: 0,
    NO_SHOW: 0,
    CANCELLED: 0,
  };

  if (!Array.isArray(appointments)) return counts;

  for (const appt of appointments) {
    counts.total += 1;
    if (appt.status === APPOINTMENT_STATUSES.CONFIRMED) counts.CONFIRMED += 1;
    else if (appt.status === APPOINTMENT_STATUSES.COMPLETED) counts.COMPLETED += 1;
    else if (appt.status === APPOINTMENT_STATUSES.NO_SHOW) counts.NO_SHOW += 1;
    else if (appt.status === APPOINTMENT_STATUSES.CANCELLED) counts.CANCELLED += 1;
  }

  return counts;
}

/**
 * Filters staff appointments by status, modality, and accent-insensitive text query.
 * @template {{ patientName: string, serviceLabel: string, serviceCode?: string, modality: string, status: string }} T
 * @param {ReadonlyArray<T>} appointments
 * @param {{ status?: string, modality?: string, query?: string }} [filters]
 * @returns {T[]}
 */
export function filterStaffAppointments(appointments, filters = {}) {
  if (!Array.isArray(appointments)) return [];
  const statusFilter = filters.status || "ALL";
  const modalityFilter = filters.modality || "ALL";
  const normalizedQuery = normalizeSearchText(filters.query);

  return appointments.filter((appt) => {
    if (statusFilter !== "ALL") {
      if (statusFilter === "ACTIVE") {
        if (appt.status === APPOINTMENT_STATUSES.CANCELLED) return false;
      } else if (appt.status !== statusFilter) {
        return false;
      }
    }

    if (modalityFilter !== "ALL" && appt.modality !== modalityFilter) {
      return false;
    }

    if (normalizedQuery) {
      const statusLabel = STAFF_APPOINTMENT_STATUS_META[appt.status]?.label ?? "";
      const haystack = normalizeSearchText(
        `${appt.patientName} ${appt.serviceLabel} ${appt.serviceCode ?? ""} ${statusLabel}`
      );
      if (!haystack.includes(normalizedQuery)) {
        return false;
      }
    }

    return true;
  });
}
