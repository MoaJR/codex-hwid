/**
 * Pure availability, timezone conversion, and interval collision engine.
 * Intervals are half-open `[start, end)` so contiguous appointments never collide.
 */

const WEEKDAY_MAP = Object.freeze({
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
});

export const WEEKDAY_LABELS_PT = Object.freeze([
  "Domingo",
  "Segunda-feira",
  "Terça-feira",
  "Quarta-feira",
  "Quinta-feira",
  "Sexta-feira",
  "Sábado",
]);

/**
 * Extracts calendar parts of a UTC Date in the target IANA timezone.
 * @param {Date} utcDate
 * @param {string} [timezone]
 */
export function utcToLocalParts(utcDate, timezone = "America/Sao_Paulo") {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "short",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });

  const parts = {};
  for (const p of dtf.formatToParts(utcDate)) {
    if (p.type !== "literal") {
      parts[p.type] = p.value;
    }
  }

  const year = Number(parts.year);
  const month = Number(parts.month);
  const day = Number(parts.day);
  const hour = Number(parts.hour) % 24;
  const minute = Number(parts.minute);
  const second = Number(parts.second);
  const dayOfWeek = WEEKDAY_MAP[parts.weekday] ?? 0;

  const dateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
  const timeLabel = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;

  return {
    year,
    month,
    day,
    hour,
    minute,
    second,
    dayOfWeek,
    minutesFromMidnight: hour * 60 + minute,
    dateKey,
    timeLabel,
  };
}

/**
 * Converts a local calendar date (`YYYY-MM-DD`) and minutes from midnight (`0..1440`)
 * in `timezone` into an exact UTC `Date`.
 *
 * @param {string} dateKey
 * @param {number} minutesFromMidnight
 * @param {string} [timezone]
 * @returns {Date}
 */
export function localDateTimeToUtc(
  dateKey,
  minutesFromMidnight,
  timezone = "America/Sao_Paulo"
) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) {
    throw new Error("INVALID_DATE_KEY");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Math.floor(minutesFromMidnight / 60);
  const minutes = minutesFromMidnight % 60;

  // Initial UTC guess assuming 00:00 offset, then refine once using observed local offset
  const targetEpochLike = Date.UTC(year, month - 1, day, hours, minutes, 0, 0);
  let guess = new Date(targetEpochLike);

  for (let i = 0; i < 2; i += 1) {
    const observed = utcToLocalParts(guess, timezone);
    const observedEpochLike = Date.UTC(
      observed.year,
      observed.month - 1,
      observed.day,
      observed.hour,
      observed.minute,
      observed.second,
      0
    );
    const diffMs = targetEpochLike - observedEpochLike;
    if (diffMs === 0) break;
    guess = new Date(guess.getTime() + diffMs);
  }

  return guess;
}

/**
 * Adds `days` calendar days to a `YYYY-MM-DD` date key cleanly.
 * @param {string} dateKey
 * @param {number} days
 * @returns {string}
 */
export function addCalendarDays(dateKey, days) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) throw new Error("INVALID_DATE_KEY");
  const d = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + days));
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/**
 * Formats minutes from midnight (`0..1440`) as `"HH:MM"`.
 * @param {number} totalMinutes
 * @returns {string}
 */
export function formatMinutesLabel(totalMinutes) {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/**
 * Half-open `[start, end)` interval overlap check. Contiguous `[a, b)` and `[b, c)` return false.
 * @param {Date | number} startA
 * @param {Date | number} endA
 * @param {Date | number} startB
 * @param {Date | number} endB
 * @returns {boolean}
 */
export function intervalsOverlap(startA, endA, startB, endB) {
  const a0 = startA instanceof Date ? startA.getTime() : startA;
  const a1 = endA instanceof Date ? endA.getTime() : endA;
  const b0 = startB instanceof Date ? startB.getTime() : startB;
  const b1 = endB instanceof Date ? endB.getTime() : endB;
  return a0 < b1 && b0 < a1;
}

/**
 * Computes UTC consultation bounds and blocked interval (including server catalog buffers).
 * @param {Date} startsAtUtc
 * @param {{ durationMinutes: number, bufferBeforeMinutes: number, bufferAfterMinutes: number }} service
 */
export function computeAppointmentBounds(startsAtUtc, service) {
  const startMs = startsAtUtc.getTime();
  const endsAt = new Date(startMs + service.durationMinutes * 60_000);
  const blockedFrom = new Date(startMs - service.bufferBeforeMinutes * 60_000);
  const blockedUntil = new Date(endsAt.getTime() + service.bufferAfterMinutes * 60_000);
  return {
    startsAt: new Date(startMs),
    endsAt,
    blockedFrom,
    blockedUntil,
  };
}

/**
 * Checks whether `[slotStart, slotEnd)` falls completely inside at least one opening window
 * (weekly active rule on that local calendar day OR an EXTRA_OPENING exception).
 */
function isCoveredByOpening({
  slotStart,
  slotEnd,
  timezone,
  rules,
  exceptions,
}) {
  // Check EXTRA_OPENING exceptions first
  for (const ex of exceptions) {
    if (ex.kind !== "EXTRA_OPENING") continue;
    const exStart = ex.startsAt instanceof Date ? ex.startsAt : new Date(ex.startsAt);
    const exEnd = ex.endsAt instanceof Date ? ex.endsAt : new Date(ex.endsAt);
    if (slotStart.getTime() >= exStart.getTime() && slotEnd.getTime() <= exEnd.getTime()) {
      return true;
    }
  }

  // Check active weekly rules on the slot's local calendar date
  const localStart = utcToLocalParts(slotStart, timezone);
  for (const rule of rules) {
    if (!rule.active || rule.dayOfWeek !== localStart.dayOfWeek) continue;
    const ruleStartUtc = localDateTimeToUtc(localStart.dateKey, rule.startMinute, timezone);
    const ruleEndUtc = localDateTimeToUtc(localStart.dateKey, rule.endMinute, timezone);
    if (
      slotStart.getTime() >= ruleStartUtc.getTime() &&
      slotEnd.getTime() <= ruleEndUtc.getTime()
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Revalidates inside a transaction whether a specific `startsAtUtc` is open and conflict-free.
 */
export function isSlotAvailableForBooking({
  startsAtUtc,
  nowUtc = new Date(),
  timezone = "America/Sao_Paulo",
  service,
  rules = [],
  exceptions = [],
  activeAppointments = [],
  excludeAppointmentId = null,
}) {
  if (!(startsAtUtc instanceof Date) || Number.isNaN(startsAtUtc.getTime())) {
    return { available: false, reason: "INVALID_TIMESTAMP" };
  }

  if (startsAtUtc.getTime() <= nowUtc.getTime()) {
    return { available: false, reason: "PAST_SLOT" };
  }

  const bounds = computeAppointmentBounds(startsAtUtc, service);

  if (
    !isCoveredByOpening({
      slotStart: bounds.startsAt,
      slotEnd: bounds.endsAt,
      timezone,
      rules,
      exceptions,
    })
  ) {
    return { available: false, reason: "OUTSIDE_AVAILABILITY" };
  }

  for (const ex of exceptions) {
    if (ex.kind !== "BLOCK") continue;
    const exStart = ex.startsAt instanceof Date ? ex.startsAt : new Date(ex.startsAt);
    const exEnd = ex.endsAt instanceof Date ? ex.endsAt : new Date(ex.endsAt);
    if (intervalsOverlap(bounds.startsAt, bounds.endsAt, exStart, exEnd)) {
      return { available: false, reason: "BLOCKED_BY_EXCEPTION" };
    }
  }

  for (const appt of activeAppointments) {
    if (appt.status === "CANCELLED") continue;
    if (excludeAppointmentId && appt.id === excludeAppointmentId) continue;
    const apptBlockedFrom =
      appt.blockedFrom instanceof Date ? appt.blockedFrom : new Date(appt.blockedFrom);
    const apptBlockedUntil =
      appt.blockedUntil instanceof Date ? appt.blockedUntil : new Date(appt.blockedUntil);
    if (
      intervalsOverlap(
        bounds.blockedFrom,
        bounds.blockedUntil,
        apptBlockedFrom,
        apptBlockedUntil
      )
    ) {
      return { available: false, reason: "DOCTOR_OVERLAP" };
    }
  }

  return { available: true, reason: "AVAILABLE", bounds };
}

/**
 * Generates chronological available slots for a service across `days` local calendar days.
 */
export function computeAvailableSlots({
  nowUtc = new Date(),
  days = 21,
  timezone = "America/Sao_Paulo",
  service,
  rules = [],
  exceptions = [],
  activeAppointments = [],
  excludeAppointmentId = null,
  maxSlots = 180,
}) {
  const stepMs = Math.max(5, service.slotStepMinutes || 30) * 60_000;
  const startLocal = utcToLocalParts(nowUtc, timezone);
  const candidateStarts = new Map();

  for (let d = 0; d < days; d += 1) {
    const dateKey = addCalendarDays(startLocal.dateKey, d);
    const dayProbeUtc = localDateTimeToUtc(dateKey, 720, timezone);
    const dayOfWeek = utcToLocalParts(dayProbeUtc, timezone).dayOfWeek;

    for (const rule of rules) {
      if (!rule.active || rule.dayOfWeek !== dayOfWeek) continue;
      const winStart = localDateTimeToUtc(dateKey, rule.startMinute, timezone).getTime();
      const winEnd = localDateTimeToUtc(dateKey, rule.endMinute, timezone).getTime();
      for (
        let cursor = winStart;
        cursor + service.durationMinutes * 60_000 <= winEnd;
        cursor += stepMs
      ) {
        if (cursor > nowUtc.getTime()) {
          candidateStarts.set(cursor, new Date(cursor));
        }
      }
    }
  }

  for (const ex of exceptions) {
    if (ex.kind !== "EXTRA_OPENING") continue;
    const winStart = (ex.startsAt instanceof Date ? ex.startsAt : new Date(ex.startsAt)).getTime();
    const winEnd = (ex.endsAt instanceof Date ? ex.endsAt : new Date(ex.endsAt)).getTime();
    for (
      let cursor = winStart;
      cursor + service.durationMinutes * 60_000 <= winEnd;
      cursor += stepMs
    ) {
      if (cursor > nowUtc.getTime()) {
        candidateStarts.set(cursor, new Date(cursor));
      }
    }
  }

  const sortedStarts = Array.from(candidateStarts.keys()).sort((a, b) => a - b);
  const slots = [];

  for (const ms of sortedStarts) {
    if (slots.length >= maxSlots) break;
    const candidate = candidateStarts.get(ms);
    const check = isSlotAvailableForBooking({
      startsAtUtc: candidate,
      nowUtc,
      timezone,
      service,
      rules,
      exceptions,
      activeAppointments,
      excludeAppointmentId,
    });

    if (check.available && check.bounds) {
      const localParts = utcToLocalParts(check.bounds.startsAt, timezone);
      slots.push({
        startsAt: check.bounds.startsAt.toISOString(),
        endsAt: check.bounds.endsAt.toISOString(),
        dateKey: localParts.dateKey,
        timeLabel: localParts.timeLabel,
      });
    }
  }

  return slots;
}
