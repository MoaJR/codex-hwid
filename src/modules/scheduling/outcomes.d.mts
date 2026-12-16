export type AppointmentStatusValue =
  | "CONFIRMED"
  | "CANCELLED"
  | "COMPLETED"
  | "NO_SHOW";

export type AppointmentOutcomeValue = "COMPLETED" | "NO_SHOW";

export const APPOINTMENT_STATUSES: Readonly<{
  CONFIRMED: "CONFIRMED";
  CANCELLED: "CANCELLED";
  COMPLETED: "COMPLETED";
  NO_SHOW: "NO_SHOW";
}>;

export const APPOINTMENT_OUTCOMES: Readonly<{
  COMPLETED: "COMPLETED";
  NO_SHOW: "NO_SHOW";
}>;

export type OutcomeEvaluationResult =
  | {
      ok: true;
      eventKind: AppointmentOutcomeValue;
      auditAction: "APPOINTMENT_COMPLETED" | "APPOINTMENT_NO_SHOW";
    }
  | {
      ok: false;
      code:
        | "VERSION_CONFLICT"
        | "INVALID_OUTCOME"
        | "INVALID_STATUS"
        | "ALREADY_FINALIZED"
        | "APPOINTMENT_NOT_STARTED";
    };

export function evaluateAppointmentOutcomeTransition(params: {
  currentStatus: string;
  targetStatus: string;
  expectedVersion: number;
  actualVersion: number;
  startsAtUtc: Date | string | number;
  nowUtc?: Date | string | number;
}): OutcomeEvaluationResult;

export function evaluateStaffCancelTransition(
  currentStatus: string
):
  | { ok: true; alreadyCancelled: boolean }
  | { ok: false; code: "APPOINTMENT_FINALIZED" | "INVALID_STATUS" };

export function canRecordAppointmentOutcome(
  status: string,
  startsAt: Date | string | number,
  nowRef?: Date | string | number
): boolean;

export function getStaffAppointmentStatusMeta(status: string): {
  label: string;
  badgeClass: string;
};

export function getPatientHistoryStatusMeta(status: string): {
  label: string;
  badgeClass: string;
};
