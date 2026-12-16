export interface ServiceDurationSpec {
  durationMinutes: number;
  slotStepMinutes?: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
}

export interface AvailabilityRuleInput {
  id?: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  active: boolean;
}

export interface AvailabilityExceptionInput {
  id?: string;
  kind: "BLOCK" | "EXTRA_OPENING";
  startsAt: Date | string;
  endsAt: Date | string;
}

export interface ActiveAppointmentWindow {
  id?: string;
  status: string;
  blockedFrom: Date | string;
  blockedUntil: Date | string;
}

export interface ComputedSlotOption {
  startsAt: string;
  endsAt: string;
  dateKey: string;
  timeLabel: string;
}

export const WEEKDAY_LABELS_PT: readonly string[];

export function utcToLocalParts(
  utcDate: Date,
  timezone?: string
): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  dayOfWeek: number;
  minutesFromMidnight: number;
  dateKey: string;
  timeLabel: string;
};

export function localDateTimeToUtc(
  dateKey: string,
  minutesFromMidnight: number,
  timezone?: string
): Date;

export function addCalendarDays(dateKey: string, days: number): string;
export function formatMinutesLabel(totalMinutes: number): string;

export function intervalsOverlap(
  startA: Date | number,
  endA: Date | number,
  startB: Date | number,
  endB: Date | number
): boolean;

export function computeAppointmentBounds(
  startsAtUtc: Date,
  service: ServiceDurationSpec
): {
  startsAt: Date;
  endsAt: Date;
  blockedFrom: Date;
  blockedUntil: Date;
};

export function isSlotAvailableForBooking(params: {
  startsAtUtc: Date;
  nowUtc?: Date;
  timezone?: string;
  service: ServiceDurationSpec;
  rules?: ReadonlyArray<AvailabilityRuleInput>;
  exceptions?: ReadonlyArray<AvailabilityExceptionInput>;
  activeAppointments?: ReadonlyArray<ActiveAppointmentWindow>;
  excludeAppointmentId?: string | null;
}): {
  available: boolean;
  reason: string;
  bounds?: {
    startsAt: Date;
    endsAt: Date;
    blockedFrom: Date;
    blockedUntil: Date;
  };
};

export function computeAvailableSlots(params: {
  nowUtc?: Date;
  days?: number;
  timezone?: string;
  service: ServiceDurationSpec;
  rules?: ReadonlyArray<AvailabilityRuleInput>;
  exceptions?: ReadonlyArray<AvailabilityExceptionInput>;
  activeAppointments?: ReadonlyArray<ActiveAppointmentWindow>;
  excludeAppointmentId?: string | null;
  maxSlots?: number;
}): ComputedSlotOption[];
