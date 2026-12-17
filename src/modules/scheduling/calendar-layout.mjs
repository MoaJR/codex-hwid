import {
  addCalendarDays,
  formatMinutesLabel,
  intervalsOverlap,
  isSlotAvailableForBooking,
  localDateTimeToUtc,
  utcToLocalParts,
} from "./availability.mjs";

const DATE_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDateKey(dateKey) {
  const m = DATE_KEY_RE.exec(dateKey);
  if (!m) {
    throw new Error("INVALID_DATE_KEY");
  }
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
  };
}

export function getDateKeyDayOfWeek(dateKey) {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0)).getUTCDay();
}

export function shiftAnchorDateKey(anchorDateKey, viewMode, direction) {
  const step = Math.trunc(direction);
  if (step === 0) return anchorDateKey;

  if (viewMode === "day") {
    return addCalendarDays(anchorDateKey, step);
  }
  if (viewMode === "week") {
    return addCalendarDays(anchorDateKey, step * 7);
  }

  const { year, month, day } = parseDateKey(anchorDateKey);
  const totalMonths = year * 12 + (month - 1) + step;
  const nextYear = Math.floor(totalMonths / 12);
  const nextMonth0 = ((totalMonths % 12) + 12) % 12;
  const daysInNextMonth = new Date(Date.UTC(nextYear, nextMonth0 + 1, 0)).getUTCDate();
  const clampedDay = Math.min(day, daysInNextMonth);

  return `${String(nextYear).padStart(4, "0")}-${String(nextMonth0 + 1).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function getWeekDateKeys(anchorDateKey, weekStartsOn = 1) {
  const dow = getDateKeyDayOfWeek(anchorDateKey);
  const offsetToStart = (dow - weekStartsOn + 7) % 7;
  const startKey = addCalendarDays(anchorDateKey, -offsetToStart);
  const keys = [];
  for (let i = 0; i < 7; i += 1) {
    keys.push(addCalendarDays(startKey, i));
  }
  return keys;
}

export function getMonthGridCells(anchorDateKey, weekStartsOn = 1) {
  const { year, month } = parseDateKey(anchorDateKey);
  const firstDateKey = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const firstDow = getDateKeyDayOfWeek(firstDateKey);
  const leadingDays = (firstDow - weekStartsOn + 7) % 7;

  const rawTotal = leadingDays + daysInMonth;
  const totalCells = rawTotal <= 35 ? 35 : 42;
  const gridStartKey = addCalendarDays(firstDateKey, -leadingDays);

  const cells = [];
  for (let i = 0; i < totalCells; i += 1) {
    const dateKey = addCalendarDays(gridStartKey, i);
    const parsed = parseDateKey(dateKey);
    cells.push({
      dateKey,
      dayNumber: parsed.day,
      inCurrentMonth: parsed.year === year && parsed.month === month,
      dayOfWeek: getDateKeyDayOfWeek(dateKey),
    });
  }
  return cells;
}

export function getVisibleDateRange(anchorDateKey, viewMode) {
  if (viewMode === "day") {
    return { startDateKey: anchorDateKey, endDateKey: anchorDateKey };
  }
  if (viewMode === "week") {
    const week = getWeekDateKeys(anchorDateKey, 1);
    return { startDateKey: week[0], endDateKey: week[6] };
  }
  const cells = getMonthGridCells(anchorDateKey, 1);
  return {
    startDateKey: cells[0].dateKey,
    endDateKey: cells[cells.length - 1].dateKey,
  };
}

export function computeVisibleHourBounds({
  rules = [],
  exceptions = [],
  appointments = [],
  pendingRequests = [],
  timezone = "America/Sao_Paulo",
  defaultStartHour = 7,
  defaultEndHour = 20,
} = {}) {
  let minMinute = defaultStartHour * 60;
  let maxMinute = defaultEndHour * 60;

  for (const r of rules) {
    if (r.active === false) continue;
    minMinute = Math.min(minMinute, r.startMinute);
    maxMinute = Math.max(maxMinute, r.endMinute);
  }

  const considerSpan = (startVal, endVal) => {
    const sDate = startVal instanceof Date ? startVal : new Date(startVal);
    const eDate = endVal instanceof Date ? endVal : new Date(endVal);
    if (Number.isNaN(sDate.getTime()) || Number.isNaN(eDate.getTime())) return;
    const sLocal = utcToLocalParts(sDate, timezone);
    const eLocal = utcToLocalParts(eDate, timezone);
    minMinute = Math.min(minMinute, sLocal.minutesFromMidnight);
    if (eLocal.dateKey === sLocal.dateKey) {
      maxMinute = Math.max(maxMinute, eLocal.minutesFromMidnight);
    } else {
      maxMinute = 1440;
    }
  };

  for (const ex of exceptions) {
    considerSpan(ex.startsAt, ex.endsAt);
  }
  for (const appt of appointments) {
    considerSpan(appt.startsAt, appt.blockedUntil ?? appt.endsAt);
  }
  for (const req of pendingRequests) {
    considerSpan(req.startsAt, req.endsAt);
  }

  const startHour = Math.max(0, Math.floor(minMinute / 60));
  const endHour = Math.min(24, Math.max(startHour + 8, Math.ceil(maxMinute / 60)));

  const hours = [];
  for (let h = startHour; h < endHour; h += 1) {
    hours.push({
      hour: h,
      minute: h * 60,
      label: formatMinutesLabel(h * 60),
    });
  }

  return {
    gridStartMinute: startHour * 60,
    gridEndMinute: endHour * 60,
    totalMinutes: (endHour - startHour) * 60,
    hours,
  };
}


export function computeDayBackgroundBands({
  dateKey,
  timezone = "America/Sao_Paulo",
  rules = [],
  exceptions = [],
  gridStartMinute,
  gridEndMinute,
}) {
  const span = Math.max(60, gridEndMinute - gridStartMinute);
  const dow = getDateKeyDayOfWeek(dateKey);
  const dayStartUtc = localDateTimeToUtc(dateKey, 0, timezone);
  const dayEndUtc = localDateTimeToUtc(addCalendarDays(dateKey, 1), 0, timezone);
  const bands = [];

  const pushBand = (rawStartMin, rawEndMin, kind, id) => {
    const clampedStart = Math.max(gridStartMinute, rawStartMin);
    const clampedEnd = Math.min(gridEndMinute, rawEndMin);
    if (clampedEnd <= clampedStart) return;
    bands.push({
      id: id ?? `${kind}-${dateKey}-${rawStartMin}`,
      kind,
      startMinute: rawStartMin,
      endMinute: rawEndMin,
      startLabel: formatMinutesLabel(Math.max(0, rawStartMin)),
      endLabel: formatMinutesLabel(Math.min(1440, rawEndMin)),
      topPct: Number((((clampedStart - gridStartMinute) / span) * 100).toFixed(4)),
      heightPct: Number((((clampedEnd - clampedStart) / span) * 100).toFixed(4)),
    });
  };

  for (const rule of rules) {
    if (rule.active === false || rule.dayOfWeek !== dow) continue;
    pushBand(rule.startMinute, rule.endMinute, "OPENING", rule.id);
  }

  for (const ex of exceptions) {
    const exStart = ex.startsAt instanceof Date ? ex.startsAt : new Date(ex.startsAt);
    const exEnd = ex.endsAt instanceof Date ? ex.endsAt : new Date(ex.endsAt);
    if (!intervalsOverlap(exStart, exEnd, dayStartUtc, dayEndUtc)) continue;

    const clippedStartMs = Math.max(dayStartUtc.getTime(), exStart.getTime());
    const clippedEndMs = Math.min(dayEndUtc.getTime(), exEnd.getTime());
    const startParts = utcToLocalParts(new Date(clippedStartMs), timezone);
    const endParts =
      clippedEndMs >= dayEndUtc.getTime()
        ? { minutesFromMidnight: 1440 }
        : utcToLocalParts(new Date(clippedEndMs), timezone);

    pushBand(
      startParts.minutesFromMidnight,
      endParts.minutesFromMidnight,
      ex.kind === "BLOCK" ? "BLOCK" : "EXTRA_OPENING",
      ex.id
    );
  }

  return bands;
}

export function layoutTimedEventsForDay({
  items,
  dateKey,
  timezone = "America/Sao_Paulo",
  gridStartMinute,
  gridEndMinute,
  minVisualMinutes = 22,
}) {
  const span = Math.max(60, gridEndMinute - gridStartMinute);
  const dayStartUtc = localDateTimeToUtc(dateKey, 0, timezone);
  const dayEndUtc = localDateTimeToUtc(addCalendarDays(dateKey, 1), 0, timezone);

  const dayItems = [];
  for (const item of items) {
    const startUtc = new Date(item.startsAt);
    const endUtc = new Date(item.endsAt);
    if (Number.isNaN(startUtc.getTime()) || Number.isNaN(endUtc.getTime())) continue;
    if (!intervalsOverlap(startUtc, endUtc, dayStartUtc, dayEndUtc)) continue;

    const clippedStartMs = Math.max(dayStartUtc.getTime(), startUtc.getTime());
    const clippedEndMs = Math.min(dayEndUtc.getTime(), endUtc.getTime());
    const sParts = utcToLocalParts(new Date(clippedStartMs), timezone);
    const eParts =
      clippedEndMs >= dayEndUtc.getTime()
        ? { minutesFromMidnight: 1440, timeLabel: "24:00" }
        : utcToLocalParts(new Date(clippedEndMs), timezone);

    const startMin = sParts.minutesFromMidnight;
    const realEndMin = Math.max(startMin + 5, eParts.minutesFromMidnight);
    const visualEndMin = Math.min(
      gridEndMinute,
      Math.max(realEndMin, startMin + minVisualMinutes)
    );

    let bufferEndMin = realEndMin;
    if (item.blockedUntil && item.status === "CONFIRMED") {
      const blockedEndUtc = new Date(item.blockedUntil);
      if (!Number.isNaN(blockedEndUtc.getTime()) && blockedEndUtc.getTime() > endUtc.getTime()) {
        const clippedBufMs = Math.min(dayEndUtc.getTime(), blockedEndUtc.getTime());
        bufferEndMin =
          clippedBufMs >= dayEndUtc.getTime()
            ? 1440
            : utcToLocalParts(new Date(clippedBufMs), timezone).minutesFromMidnight;
      }
    }

    const clampedTopMin = Math.max(gridStartMinute, startMin);
    const clampedBottomMin = Math.min(gridEndMinute, visualEndMin);
    if (clampedBottomMin <= clampedTopMin) continue;

    dayItems.push({
      item,
      startMin: clampedTopMin,
      endMin: clampedBottomMin,
      realEndMin,
      bufferEndMin: Math.min(gridEndMinute, Math.max(realEndMin, bufferEndMin)),
      startLabel: sParts.timeLabel,
      endLabel: eParts.timeLabel,
    });
  }

  dayItems.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);

  const positioned = [];
  let cluster = [];
  let clusterMaxEnd = -1;

  const flushCluster = (entries) => {
    if (entries.length === 0) return;
    const laneEnds = [];
    const assigned = [];

    for (const entry of entries) {
      let laneIdx = laneEnds.findIndex((endMin) => endMin <= entry.startMin);
      if (laneIdx === -1) {
        laneIdx = laneEnds.length;
        laneEnds.push(entry.endMin);
      } else {
        laneEnds[laneIdx] = entry.endMin;
      }
      assigned.push({ entry, laneIdx });
    }

    const laneCount = Math.max(1, laneEnds.length);
    for (const { entry, laneIdx } of assigned) {
      const topPct = ((entry.startMin - gridStartMinute) / span) * 100;
      const heightPct = ((entry.endMin - entry.startMin) / span) * 100;
      const bufferMinutes = Math.max(0, entry.bufferEndMin - entry.realEndMin);
      const bufferHeightPct = (bufferMinutes / span) * 100;
      const widthPct = 100 / laneCount;
      const leftPct = laneIdx * widthPct;

      positioned.push({
        item: entry.item,
        startLabel: entry.startLabel,
        endLabel: entry.endLabel,
        laneIndex: laneIdx,
        laneCount,
        topPct: Number(topPct.toFixed(4)),
        heightPct: Number(heightPct.toFixed(4)),
        bufferMinutes,
        bufferHeightPct: Number(bufferHeightPct.toFixed(4)),
        leftPct: Number(leftPct.toFixed(4)),
        widthPct: Number(widthPct.toFixed(4)),
      });
    }
  };

  for (const entry of dayItems) {
    if (cluster.length === 0) {
      cluster = [entry];
      clusterMaxEnd = entry.endMin;
    } else if (entry.startMin < clusterMaxEnd) {
      cluster.push(entry);
      clusterMaxEnd = Math.max(clusterMaxEnd, entry.endMin);
    } else {
      flushCluster(cluster);
      cluster = [entry];
      clusterMaxEnd = entry.endMin;
    }
  }
  flushCluster(cluster);

  return positioned;
}


export function snapPointerToSlot({
  dateKey,
  offsetRatio,
  gridStartMinute,
  gridEndMinute,
  stepMinutes = 30,
  durationMinutes = 30,
  timezone = "America/Sao_Paulo",
}) {
  const clampedRatio = Math.max(0, Math.min(1, offsetRatio));
  const step = Math.max(5, stepMinutes);
  const rawMinute = gridStartMinute + clampedRatio * (gridEndMinute - gridStartMinute);
  const maxStart = Math.max(gridStartMinute, gridEndMinute - Math.max(step, durationMinutes));
  const snapped = Math.min(
    maxStart,
    Math.max(gridStartMinute, Math.round(rawMinute / step) * step)
  );
  const utcDate = localDateTimeToUtc(dateKey, snapped, timezone);

  return {
    dateKey,
    minuteFromMidnight: snapped,
    timeLabel: formatMinutesLabel(snapped),
    startsAtIso: utcDate.toISOString(),
  };
}

export function computeNowIndicator({
  nowMs,
  timezone = "America/Sao_Paulo",
  gridStartMinute,
  gridEndMinute,
}) {
  const parts = utcToLocalParts(new Date(nowMs), timezone);
  const visible =
    parts.minutesFromMidnight >= gridStartMinute && parts.minutesFromMidnight <= gridEndMinute;
  const span = Math.max(60, gridEndMinute - gridStartMinute);
  const topPct = visible
    ? Number((((parts.minutesFromMidnight - gridStartMinute) / span) * 100).toFixed(4))
    : null;

  return {
    todayDateKey: parts.dateKey,
    timeLabel: parts.timeLabel,
    visible,
    topPct,
  };
}

export function summarizeMonthDay({
  dateKey,
  timezone = "America/Sao_Paulo",
  appointments = [],
  pendingRequests = [],
  rules = [],
  exceptions = [],
}) {
  const dow = getDateKeyDayOfWeek(dateKey);
  const dayStartUtc = localDateTimeToUtc(dateKey, 0, timezone);
  const dayEndUtc = localDateTimeToUtc(addCalendarDays(dateKey, 1), 0, timezone);

  const counts = {
    confirmed: 0,
    completed: 0,
    noShow: 0,
    cancelled: 0,
    pending: 0,
  };

  const preview = [];

  for (const appt of appointments) {
    const sParts = utcToLocalParts(new Date(appt.startsAt), timezone);
    if (sParts.dateKey !== dateKey) continue;
    if (appt.status === "CONFIRMED") counts.confirmed += 1;
    else if (appt.status === "COMPLETED") counts.completed += 1;
    else if (appt.status === "NO_SHOW") counts.noShow += 1;
    else if (appt.status === "CANCELLED") counts.cancelled += 1;

    preview.push({
      id: appt.id,
      kind: "APPOINTMENT",
      status: appt.status,
      timeLabel: sParts.timeLabel,
      label: appt.patientName,
    });
  }

  for (const req of pendingRequests) {
    const sParts = utcToLocalParts(new Date(req.startsAt), timezone);
    if (sParts.dateKey !== dateKey) continue;
    counts.pending += 1;
    preview.push({
      id: req.id,
      kind: "REQUEST",
      status: "PENDING",
      timeLabel: sParts.timeLabel,
      label: req.patientName,
    });
  }

  preview.sort((a, b) => a.timeLabel.localeCompare(b.timeLabel));

  let hasOpening = rules.some((r) => r.active !== false && r.dayOfWeek === dow);
  let hasBlock = false;

  for (const ex of exceptions) {
    const exStart = ex.startsAt instanceof Date ? ex.startsAt : new Date(ex.startsAt);
    const exEnd = ex.endsAt instanceof Date ? ex.endsAt : new Date(ex.endsAt);
    if (!intervalsOverlap(exStart, exEnd, dayStartUtc, dayEndUtc)) continue;
    if (ex.kind === "EXTRA_OPENING") hasOpening = true;
    if (ex.kind === "BLOCK") hasBlock = true;
  }

  return {
    counts,
    totalActive: counts.confirmed + counts.completed + counts.noShow + counts.pending,
    hasOpening,
    hasBlock,
    preview,
  };
}

export function validateDropSlot({
  startsAtIso,
  nowMs,
  timezone = "America/Sao_Paulo",
  durationMinutes,
  bufferBeforeMinutes = 0,
  bufferAfterMinutes = 0,
  rules = [],
  exceptions = [],
  appointments = [],
  excludeAppointmentId = null,
}) {
  const check = isSlotAvailableForBooking({
    startsAtUtc: new Date(startsAtIso),
    nowUtc: new Date(nowMs),
    timezone,
    service: {
      durationMinutes,
      bufferBeforeMinutes,
      bufferAfterMinutes,
    },
    rules,
    exceptions,
    activeAppointments: appointments,
    excludeAppointmentId,
  });

  if (check.available) {
    return { valid: true, reason: "AVAILABLE", label: "Horário livre" };
  }

  const labels = {
    PAST_SLOT: "Horário já decorrido",
    OUTSIDE_AVAILABILITY: "Fora do expediente",
    BLOCKED_BY_EXCEPTION: "Período bloqueado",
    DOCTOR_OVERLAP: "Conflito com consulta/preparo",
  };

  return {
    valid: false,
    reason: check.reason,
    label: labels[check.reason] ?? "Horário indisponível",
  };
}

export function computeDraggedRange({
  dateKey,
  startRatio,
  currentRatio,
  gridStartMinute,
  gridEndMinute,
  stepMinutes = 30,
  minDurationMinutes,
  timezone = "America/Sao_Paulo",
}) {
  const step = Math.max(5, stepMinutes);
  const minDur = Math.max(step, minDurationMinutes ?? step);
  const span = Math.max(60, gridEndMinute - gridStartMinute);

  const r0 = Math.max(0, Math.min(1, Math.min(startRatio, currentRatio)));
  const r1 = Math.max(0, Math.min(1, Math.max(startRatio, currentRatio)));

  const rawStart = gridStartMinute + r0 * span;
  const rawEnd = gridStartMinute + r1 * span;

  let snappedStart = Math.max(
    gridStartMinute,
    Math.min(gridEndMinute - minDur, Math.floor(rawStart / step) * step)
  );
  const snappedEnd = Math.min(
    gridEndMinute,
    Math.max(snappedStart + minDur, Math.ceil(rawEnd / step) * step)
  );

  if (snappedEnd - snappedStart < minDur) {
    snappedStart = Math.max(gridStartMinute, snappedEnd - minDur);
  }

  const startsAtUtc = localDateTimeToUtc(dateKey, snappedStart, timezone);
  const endsAtUtc = localDateTimeToUtc(dateKey, snappedEnd, timezone);

  return {
    dateKey,
    startMinute: snappedStart,
    endMinute: snappedEnd,
    durationMinutes: snappedEnd - snappedStart,
    startLabel: formatMinutesLabel(snappedStart),
    endLabel: formatMinutesLabel(snappedEnd),
    startsAtIso: startsAtUtc.toISOString(),
    endsAtIso: endsAtUtc.toISOString(),
    topPct: Number((((snappedStart - gridStartMinute) / span) * 100).toFixed(4)),
    heightPct: Number((((snappedEnd - snappedStart) / span) * 100).toFixed(4)),
  };
}

export function computeResizedExceptionRange({
  dateKey,
  startMinuteFixed,
  currentRatio,
  gridStartMinute,
  gridEndMinute,
  stepMinutes = 30,
  timezone = "America/Sao_Paulo",
}) {
  const step = Math.max(5, stepMinutes);
  const span = Math.max(60, gridEndMinute - gridStartMinute);
  const clampedStart = Math.max(0, Math.min(gridEndMinute - step, startMinuteFixed));
  const rawEnd = gridStartMinute + Math.max(0, Math.min(1, currentRatio)) * span;
  const snappedEnd = Math.min(
    gridEndMinute,
    Math.max(clampedStart + step, Math.round(rawEnd / step) * step)
  );

  const startsAtUtc = localDateTimeToUtc(dateKey, clampedStart, timezone);
  const endsAtUtc = localDateTimeToUtc(dateKey, snappedEnd, timezone);
  const visibleStart = Math.max(gridStartMinute, clampedStart);

  return {
    dateKey,
    startMinute: clampedStart,
    endMinute: snappedEnd,
    durationMinutes: snappedEnd - clampedStart,
    startLabel: formatMinutesLabel(clampedStart),
    endLabel: formatMinutesLabel(snappedEnd),
    startsAtIso: startsAtUtc.toISOString(),
    endsAtIso: endsAtUtc.toISOString(),
    topPct: Number((((visibleStart - gridStartMinute) / span) * 100).toFixed(4)),
    heightPct: Number((((snappedEnd - visibleStart) / span) * 100).toFixed(4)),
  };
}

export function computeSteppedExceptionBounds({
  startsAtIso,
  endsAtIso,
  deltaEndMinutes,
  minDurationMinutes = 15,
  maxDurationMinutes = 24 * 60,
}) {
  const startMs = Date.parse(startsAtIso);
  const endMs = Date.parse(endsAtIso);
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return {
      startsAtIso,
      endsAtIso,
      durationMinutes: 0,
      changed: false,
    };
  }

  const minDur = Math.max(5, minDurationMinutes);
  const maxDur = Math.max(minDur, maxDurationMinutes);
  const currentDurationMinutes = Math.round((endMs - startMs) / 60_000);
  const nextDurationMinutes = Math.min(
    maxDur,
    Math.max(minDur, currentDurationMinutes + deltaEndMinutes)
  );
  const nextEndsAtIso = new Date(startMs + nextDurationMinutes * 60_000).toISOString();

  return {
    startsAtIso: new Date(startMs).toISOString(),
    endsAtIso: nextEndsAtIso,
    durationMinutes: nextDurationMinutes,
    changed: nextDurationMinutes !== currentDurationMinutes,
  };
}

export function computeDayOccupancy({
  dateKey,
  timezone = "America/Sao_Paulo",
  rules = [],
  exceptions = [],
  appointments = [],
}) {
  const dow = getDateKeyDayOfWeek(dateKey);
  const dayStartUtc = localDateTimeToUtc(dateKey, 0, timezone);
  const dayEndUtc = localDateTimeToUtc(addCalendarDays(dateKey, 1), 0, timezone);

  let openMinutes = 0;
  for (const r of rules) {
    if (r.active === false || r.dayOfWeek !== dow) continue;
    openMinutes += Math.max(0, r.endMinute - r.startMinute);
  }
  for (const ex of exceptions) {
    const exStart = ex.startsAt instanceof Date ? ex.startsAt : new Date(ex.startsAt);
    const exEnd = ex.endsAt instanceof Date ? ex.endsAt : new Date(ex.endsAt);
    if (!intervalsOverlap(exStart, exEnd, dayStartUtc, dayEndUtc)) continue;
    const overlapMin = Math.round(
      (Math.min(dayEndUtc.getTime(), exEnd.getTime()) -
        Math.max(dayStartUtc.getTime(), exStart.getTime())) /
        60_000
    );
    if (ex.kind === "EXTRA_OPENING") openMinutes += Math.max(0, overlapMin);
    if (ex.kind === "BLOCK") openMinutes = Math.max(0, openMinutes - Math.max(0, overlapMin));
  }

  let bookedMinutes = 0;
  let activeCount = 0;
  for (const a of appointments) {
    if (a.status === "CANCELLED") continue;
    const sParts = utcToLocalParts(new Date(a.startsAt), timezone);
    if (sParts.dateKey !== dateKey) continue;
    bookedMinutes += Math.max(15, a.durationMinutes || 30);
    activeCount += 1;
  }

  const occupancyPct =
    openMinutes > 0
      ? Math.min(100, Math.round((bookedMinutes / openMinutes) * 100))
      : activeCount > 0
        ? 100
        : 0;

  return {
    openMinutes,
    bookedMinutes,
    activeCount,
    occupancyPct,
  };
}

export function findNextAvailableSlot(slotsByService = {}, preferredServiceCode = "") {
  if (preferredServiceCode && Array.isArray(slotsByService[preferredServiceCode])) {
    const first = slotsByService[preferredServiceCode][0];
    if (first) {
      return { serviceCode: preferredServiceCode, slot: first };
    }
  }
  let best = null;
  for (const [code, list] of Object.entries(slotsByService)) {
    if (!Array.isArray(list) || !list[0]) continue;
    if (!best || Date.parse(list[0].startsAt) < Date.parse(best.slot.startsAt)) {
      best = { serviceCode: code, slot: list[0] };
    }
  }
  return best;
}
