/**
 * Pure domain policy and status presentation metadata for operational appointment outcomes.
 */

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

const STAFF_STATUS_META = Object.freeze({
  CONFIRMED: Object.freeze({ label: "Confirmada", badgeClass: "status-info" }),
  COMPLETED: Object.freeze({ label: "Concluída", badgeClass: "status-success" }),
  NO_SHOW: Object.freeze({ label: "Não compareceu", badgeClass: "status-warning" }),
  CANCELLED: Object.freeze({ label: "Cancelada", badgeClass: "status-danger" }),
});

const PATIENT_HISTORY_STATUS_META = Object.freeze({
  COMPLETED: Object.freeze({ label: "Concluído", badgeClass: "status-success" }),
  NO_SHOW: Object.freeze({ label: "Ausência registrada", badgeClass: "status-warning" }),
  CANCELLED: Object.freeze({ label: "Cancelado", badgeClass: "status-danger" }),
  CONFIRMED: Object.freeze({ label: "Aguardando registro", badgeClass: "" }),
});

function toEpochMs(value) {
  if (typeof value === "number") return value;
  if (value instanceof Date) return value.getTime();
  if (typeof value === "string") return Date.parse(value);
  return Number.NaN;
}

/**
 * Pure state machine validation for staff outcome transitions (`CONFIRMED` -> `COMPLETED` | `NO_SHOW`).
 * Requires matching optimistic `version` and `startsAt <= now`.
 *
 * @param {{
 *   currentStatus: string,
 *   targetStatus: string,
 *   expectedVersion: number,
 *   actualVersion: number,
 *   startsAtUtc: Date | string | number,
 *   nowUtc?: Date | string | number
 * }} params
 */
export function evaluateAppointmentOutcomeTransition({
  currentStatus,
  targetStatus,
  expectedVersion,
  actualVersion,
  startsAtUtc,
  nowUtc = new Date(),
}) {
  if (
    targetStatus !== APPOINTMENT_OUTCOMES.COMPLETED &&
    targetStatus !== APPOINTMENT_OUTCOMES.NO_SHOW
  ) {
    return { ok: false, code: "INVALID_OUTCOME" };
  }

  if (actualVersion !== expectedVersion) {
    return { ok: false, code: "VERSION_CONFLICT" };
  }

  if (currentStatus === APPOINTMENT_STATUSES.CANCELLED) {
    return { ok: false, code: "INVALID_STATUS" };
  }

  if (
    currentStatus === APPOINTMENT_STATUSES.COMPLETED ||
    currentStatus === APPOINTMENT_STATUSES.NO_SHOW
  ) {
    return { ok: false, code: "ALREADY_FINALIZED" };
  }

  if (currentStatus !== APPOINTMENT_STATUSES.CONFIRMED) {
    return { ok: false, code: "INVALID_STATUS" };
  }

  const startsMs = toEpochMs(startsAtUtc);
  const nowMs = toEpochMs(nowUtc);
  if (!Number.isFinite(startsMs) || !Number.isFinite(nowMs) || startsMs > nowMs) {
    return { ok: false, code: "APPOINTMENT_NOT_STARTED" };
  }

  return {
    ok: true,
    eventKind: targetStatus,
    auditAction:
      targetStatus === APPOINTMENT_OUTCOMES.COMPLETED
        ? "APPOINTMENT_COMPLETED"
        : "APPOINTMENT_NO_SHOW",
  };
}

/**
 * Evaluates whether staff cancellation is permitted for an appointment's current status.
 * Preserves idempotency on already CANCELLED rows and blocks cancelling finalized outcomes.
 *
 * @param {string} currentStatus
 */
export function evaluateStaffCancelTransition(currentStatus) {
  if (currentStatus === APPOINTMENT_STATUSES.CANCELLED) {
    return { ok: true, alreadyCancelled: true };
  }
  if (
    currentStatus === APPOINTMENT_STATUSES.COMPLETED ||
    currentStatus === APPOINTMENT_STATUSES.NO_SHOW
  ) {
    return { ok: false, code: "APPOINTMENT_FINALIZED" };
  }
  if (currentStatus !== APPOINTMENT_STATUSES.CONFIRMED) {
    return { ok: false, code: "INVALID_STATUS" };
  }
  return { ok: true, alreadyCancelled: false };
}

/**
 * Returns whether an appointment is eligible in UI to receive an outcome transition.
 *
 * @param {string} status
 * @param {Date | string | number} startsAt
 * @param {Date | string | number} [nowRef]
 */
export function canRecordAppointmentOutcome(status, startsAt, nowRef = Date.now()) {
  if (status !== APPOINTMENT_STATUSES.CONFIRMED) return false;
  const startsMs = toEpochMs(startsAt);
  const nowMs = toEpochMs(nowRef);
  return Number.isFinite(startsMs) && Number.isFinite(nowMs) && startsMs <= nowMs;
}

/**
 * Returns semantic badge metadata for staff agenda views.
 * @param {string} status
 */
export function getStaffAppointmentStatusMeta(status) {
  return (
    STAFF_STATUS_META[status] ?? {
      label: String(status),
      badgeClass: "",
    }
  );
}

/**
 * Returns semantic badge metadata for patient portal recent history views.
 * @param {string} status
 */
export function getPatientHistoryStatusMeta(status) {
  return (
    PATIENT_HISTORY_STATUS_META[status] ?? {
      label: String(status),
      badgeClass: "",
    }
  );
}
