export type AppointmentStatusName =
  | "CONFIRMED"
  | "CANCELLED"
  | "COMPLETED"
  | "NO_SHOW";

export type AppointmentOutcomeName = "COMPLETED" | "NO_SHOW";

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

export const STAFF_APPOINTMENT_STATUS_META: Readonly<
  Record<AppointmentStatusName, Readonly<{ label: string; badgeClass: string }>>
>;

export const PATIENT_APPOINTMENT_STATUS_META: Readonly<
  Record<AppointmentStatusName, Readonly<{ label: string; badgeClass: string }>>
>;

export function canRecordAppointmentOutcome(
  appointment: { status?: string; startsAt?: Date | string } | null | undefined,
  now?: Date | string | number
): boolean;

export function evaluateAppointmentOutcomeTransition(
  actor: { userId?: string | null; roles?: unknown } | null | undefined,
  appointment:
    | {
        status: string;
        version: number;
        startsAt: Date | string;
        doctorUserId?: string | null;
      }
    | null
    | undefined,
  targetStatus: string,
  expectedVersion: number,
  now?: Date | string | number
):
  | {
      ok: true;
      code: "ALLOWED";
      nextStatus: AppointmentOutcomeName;
      eventKind: AppointmentOutcomeName;
      auditAction: "APPOINTMENT_COMPLETED" | "APPOINTMENT_NO_SHOW";
    }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "INVALID_TARGET_STATUS"
        | "NOT_FOUND"
        | "VERSION_CONFLICT"
        | "INVALID_STATUS_TRANSITION"
        | "APPOINTMENT_NOT_STARTED";
    };

export function summarizeAppointmentStatuses(
  appointments: ReadonlyArray<{ status: string }>
): {
  total: number;
  CONFIRMED: number;
  COMPLETED: number;
  NO_SHOW: number;
  CANCELLED: number;
};

export function filterStaffAppointments<
  T extends {
    patientName: string;
    serviceLabel: string;
    serviceCode?: string;
    modality: string;
    status: string;
  },
>(
  appointments: ReadonlyArray<T>,
  filters?: {
    status?: "ALL" | AppointmentStatusName | "ACTIVE";
    modality?: "ALL" | "IN_PERSON" | "ONLINE";
    query?: string;
  }
): T[];
