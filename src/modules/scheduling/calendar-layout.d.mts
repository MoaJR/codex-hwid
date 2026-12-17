export type CalendarViewMode = "day" | "week" | "month";

export interface MonthGridCell {
  dateKey: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  dayOfWeek: number;
}

export interface HourAxisTick {
  hour: number;
  minute: number;
  label: string;
}

export interface VisibleHourBounds {
  gridStartMinute: number;
  gridEndMinute: number;
  totalMinutes: number;
  hours: HourAxisTick[];
}

export interface DayBackgroundBand {
  id: string;
  kind: "OPENING" | "EXTRA_OPENING" | "BLOCK";
  startMinute: number;
  endMinute: number;
  startLabel: string;
  endLabel: string;
  topPct: number;
  heightPct: number;
}

export interface PositionedCalendarEvent<T> {
  item: T;
  startLabel: string;
  endLabel: string;
  laneIndex: number;
  laneCount: number;
  topPct: number;
  heightPct: number;
  bufferMinutes: number;
  bufferHeightPct: number;
  leftPct: number;
  widthPct: number;
}

export interface SnappedSlotResult {
  dateKey: string;
  minuteFromMidnight: number;
  timeLabel: string;
  startsAtIso: string;
}

export interface NowIndicatorState {
  todayDateKey: string;
  timeLabel: string;
  visible: boolean;
  topPct: number | null;
}

export interface MonthDayPreviewItem {
  id: string;
  kind: "APPOINTMENT" | "REQUEST";
  status: string;
  timeLabel: string;
  label: string;
}

export interface MonthDaySummary {
  counts: {
    confirmed: number;
    completed: number;
    noShow: number;
    cancelled: number;
    pending: number;
  };
  totalActive: number;
  hasOpening: boolean;
  hasBlock: boolean;
  preview: MonthDayPreviewItem[];
}

export function parseDateKey(dateKey: string): { year: number; month: number; day: number };
export function getDateKeyDayOfWeek(dateKey: string): number;
export function shiftAnchorDateKey(
  anchorDateKey: string,
  viewMode: CalendarViewMode,
  direction: number
): string;
export function getWeekDateKeys(anchorDateKey: string, weekStartsOn?: number): string[];
export function getMonthGridCells(anchorDateKey: string, weekStartsOn?: number): MonthGridCell[];
export function getVisibleDateRange(
  anchorDateKey: string,
  viewMode: CalendarViewMode
): { startDateKey: string; endDateKey: string };

export function computeVisibleHourBounds(params?: {
  rules?: Array<{ active?: boolean; startMinute: number; endMinute: number }>;
  exceptions?: Array<{ startsAt: string | Date; endsAt: string | Date }>;
  appointments?: Array<{
    startsAt: string | Date;
    endsAt: string | Date;
    blockedUntil?: string | Date;
  }>;
  pendingRequests?: Array<{ startsAt: string | Date; endsAt: string | Date }>;
  timezone?: string;
  defaultStartHour?: number;
  defaultEndHour?: number;
}): VisibleHourBounds;

export function computeDayBackgroundBands(params: {
  dateKey: string;
  timezone?: string;
  rules?: Array<{
    id?: string;
    active?: boolean;
    dayOfWeek: number;
    startMinute: number;
    endMinute: number;
  }>;
  exceptions?: Array<{
    id: string;
    kind: "BLOCK" | "EXTRA_OPENING";
    startsAt: string | Date;
    endsAt: string | Date;
  }>;
  gridStartMinute: number;
  gridEndMinute: number;
}): DayBackgroundBand[];

export function layoutTimedEventsForDay<
  T extends {
    id: string;
    startsAt: string;
    endsAt: string;
    blockedUntil?: string;
    status?: string;
  },
>(params: {
  items: T[];
  dateKey: string;
  timezone?: string;
  gridStartMinute: number;
  gridEndMinute: number;
  minVisualMinutes?: number;
}): Array<PositionedCalendarEvent<T>>;

export function snapPointerToSlot(params: {
  dateKey: string;
  offsetRatio: number;
  gridStartMinute: number;
  gridEndMinute: number;
  stepMinutes?: number;
  durationMinutes?: number;
  timezone?: string;
}): SnappedSlotResult;

export function computeNowIndicator(params: {
  nowMs: number;
  timezone?: string;
  gridStartMinute: number;
  gridEndMinute: number;
}): NowIndicatorState;

export function summarizeMonthDay(params: {
  dateKey: string;
  timezone?: string;
  appointments: Array<{
    id: string;
    patientName: string;
    startsAt: string;
    status: string;
    modality: string;
  }>;
  pendingRequests: Array<{ id: string; patientName: string; startsAt: string }>;
  rules: Array<{ active?: boolean; dayOfWeek: number }>;
  exceptions: Array<{
    kind: "BLOCK" | "EXTRA_OPENING";
    startsAt: string | Date;
    endsAt: string | Date;
  }>;
}): MonthDaySummary;
