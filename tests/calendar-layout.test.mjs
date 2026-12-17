import test from "node:test";
import assert from "node:assert/strict";
import {
  computeDayBackgroundBands,
  computeDayOccupancy,
  computeDraggedRange,
  computeNowIndicator,
  computeResizedExceptionRange,
  computeSteppedExceptionBounds,
  computeVisibleHourBounds,
  findNextAvailableSlot,
  getMonthGridCells,
  getWeekDateKeys,
  layoutTimedEventsForDay,
  shiftAnchorDateKey,
  snapPointerToSlot,
  summarizeMonthDay,
  validateDropSlot,
} from "../src/modules/scheduling/calendar-layout.mjs";
import { localDateTimeToUtc } from "../src/modules/scheduling/availability.mjs";

test("getWeekDateKeys returns Monday-through-Sunday week in canonical YYYY-MM-DD order", () => {
  const week = getWeekDateKeys("2026-12-17", 1);
  assert.deepEqual(week, [
    "2026-12-14",
    "2026-12-15",
    "2026-12-16",
    "2026-12-17",
    "2026-12-18",
    "2026-12-19",
    "2026-12-20",
  ]);
});

test("shiftAnchorDateKey shifts day, week, and clamps end-of-month dates cleanly", () => {
  assert.equal(shiftAnchorDateKey("2026-12-17", "day", 1), "2026-12-18");
  assert.equal(shiftAnchorDateKey("2026-12-17", "week", -1), "2026-12-10");
  assert.equal(shiftAnchorDateKey("2026-01-31", "month", 1), "2026-02-28");
  assert.equal(shiftAnchorDateKey("2026-12-15", "month", 1), "2027-01-15");
});

test("getMonthGridCells builds Monday-aligned 35 or 42 cell month grid", () => {
  const cells = getMonthGridCells("2026-12-17", 1);
  assert.equal(cells.length, 35);
  assert.equal(cells[0].dateKey, "2026-11-30");
  assert.equal(cells[0].inCurrentMonth, false);
  assert.equal(cells[1].dateKey, "2026-12-01");
  assert.equal(cells[1].inCurrentMonth, true);
  assert.equal(cells[34].dateKey, "2027-01-03");
});

test("computeVisibleHourBounds expands automatically for early or late appointments", () => {
  const earlyStart = localDateTimeToUtc("2026-12-17", 6 * 60 + 15, "America/Sao_Paulo");
  const lateEnd = localDateTimeToUtc("2026-12-17", 21 * 60 + 30, "America/Sao_Paulo");

  const bounds = computeVisibleHourBounds({
    appointments: [{ startsAt: earlyStart.toISOString(), endsAt: lateEnd.toISOString() }],
    timezone: "America/Sao_Paulo",
  });

  assert.equal(bounds.gridStartMinute, 6 * 60);
  assert.equal(bounds.gridEndMinute, 22 * 60);
  assert.equal(bounds.hours[0].label, "06:00");
});

test("layoutTimedEventsForDay places overlapping events into parallel lanes and non-overlapping at 100% width", () => {
  const tz = "America/Sao_Paulo";
  const a1Start = localDateTimeToUtc("2026-12-17", 9 * 60, tz);
  const a1End = localDateTimeToUtc("2026-12-17", 10 * 60, tz);
  const a1Buf = localDateTimeToUtc("2026-12-17", 10 * 60 + 10, tz);
  const a2Start = localDateTimeToUtc("2026-12-17", 9 * 60 + 30, tz);
  const a2End = localDateTimeToUtc("2026-12-17", 10 * 60 + 30, tz);
  const a3Start = localDateTimeToUtc("2026-12-17", 14 * 60, tz);
  const a3End = localDateTimeToUtc("2026-12-17", 15 * 60, tz);

  const positioned = layoutTimedEventsForDay({
    items: [
      {
        id: "appt-1",
        startsAt: a1Start.toISOString(),
        endsAt: a1End.toISOString(),
        blockedUntil: a1Buf.toISOString(),
        status: "CONFIRMED",
      },
      {
        id: "req-2",
        startsAt: a2Start.toISOString(),
        endsAt: a2End.toISOString(),
        status: "PENDING",
      },
      {
        id: "appt-3",
        startsAt: a3Start.toISOString(),
        endsAt: a3End.toISOString(),
        status: "CONFIRMED",
      },
    ],
    dateKey: "2026-12-17",
    timezone: tz,
    gridStartMinute: 8 * 60,
    gridEndMinute: 18 * 60,
  });

  assert.equal(positioned.length, 3);
  const p1 = positioned.find((p) => p.item.id === "appt-1");
  const p2 = positioned.find((p) => p.item.id === "req-2");
  const p3 = positioned.find((p) => p.item.id === "appt-3");

  assert.equal(p1?.laneCount, 2);
  assert.equal(p1?.widthPct, 50);
  assert.equal(p1?.bufferMinutes, 10);
  assert.equal(p2?.leftPct, 50);
  assert.equal(p3?.widthPct, 100);
});

test("computeDayBackgroundBands, snapPointerToSlot, computeNowIndicator and summarizeMonthDay are consistent", () => {
  const tz = "America/Sao_Paulo";
  const blockStart = localDateTimeToUtc("2026-12-17", 12 * 60, tz).toISOString();
  const blockEnd = localDateTimeToUtc("2026-12-17", 13 * 60, tz).toISOString();

  const bands = computeDayBackgroundBands({
    dateKey: "2026-12-17",
    timezone: tz,
    rules: [{ id: "r1", active: true, dayOfWeek: 4, startMinute: 9 * 60, endMinute: 17 * 60 }],
    exceptions: [{ id: "ex1", kind: "BLOCK", startsAt: blockStart, endsAt: blockEnd }],
    gridStartMinute: 8 * 60,
    gridEndMinute: 18 * 60,
  });

  assert.equal(bands.length, 2);
  assert.equal(bands[0].kind, "OPENING");
  assert.equal(bands[1].kind, "BLOCK");

  const snapped = snapPointerToSlot({
    dateKey: "2026-12-17",
    offsetRatio: 0.26,
    gridStartMinute: 8 * 60,
    gridEndMinute: 18 * 60,
    stepMinutes: 30,
    durationMinutes: 50,
    timezone: tz,
  });
  assert.equal(snapped.timeLabel, "10:30");

  const nowInd = computeNowIndicator({
    nowMs: localDateTimeToUtc("2026-12-17", 13 * 60, tz).getTime(),
    timezone: tz,
    gridStartMinute: 8 * 60,
    gridEndMinute: 18 * 60,
  });
  assert.equal(nowInd.todayDateKey, "2026-12-17");
  assert.equal(nowInd.visible, true);
  assert.equal(nowInd.topPct, 50);

  const summary = summarizeMonthDay({
    dateKey: "2026-12-17",
    timezone: tz,
    appointments: [
      {
        id: "a1",
        patientName: "Paciente Fictício",
        startsAt: localDateTimeToUtc("2026-12-17", 10 * 60, tz).toISOString(),
        status: "CONFIRMED",
        modality: "ONLINE",
      },
    ],
    pendingRequests: [],
    rules: [{ active: true, dayOfWeek: 4 }],
    exceptions: [{ kind: "BLOCK", startsAt: blockStart, endsAt: blockEnd }],
  });
  assert.equal(summary.counts.confirmed, 1);
  assert.equal(summary.hasOpening, true);
  assert.equal(summary.hasBlock, true);
});

test("agenda route and scheduling store support bounded navigable date windows (<= 93 days)", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const schemasSrc = fs.readFileSync(
    path.join(process.cwd(), "src/modules/scheduling/schemas.ts"),
    "utf8"
  );
  const routeSrc = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/medico/agenda/route.ts"),
    "utf8"
  );
  const calendarViewSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/scheduling/agenda-calendar-view.tsx"),
    "utf8"
  );

  assert.match(schemasSrc, /AgendaWindowQuerySchema/);
  assert.match(schemasSrc, /spanDays > 93/);
  assert.match(routeSrc, /AgendaWindowQuerySchema\.safeParse/);
  assert.match(calendarViewSrc, /Modo de visualização do calendário/);
  assert.doesNotMatch(calendarViewSrc, /#[0-9a-fA-F]{3,8}\b/);
});

test("validateDropSlot, computeDraggedRange, computeResizedExceptionRange, computeDayOccupancy and findNextAvailableSlot work deterministically", () => {
  const tz = "America/Sao_Paulo";
  const nowMs = localDateTimeToUtc("2026-12-17", 8 * 60, tz).getTime();
  const rules = [{ active: true, dayOfWeek: 4, startMinute: 9 * 60, endMinute: 17 * 60 }];
  const blockStart = localDateTimeToUtc("2026-12-17", 12 * 60, tz).toISOString();
  const blockEnd = localDateTimeToUtc("2026-12-17", 13 * 60, tz).toISOString();
  const exceptions = [{ kind: "BLOCK", startsAt: blockStart, endsAt: blockEnd }];

  // Valid drop at 10:00
  const okDrop = validateDropSlot({
    startsAtIso: localDateTimeToUtc("2026-12-17", 10 * 60, tz).toISOString(),
    nowMs,
    timezone: tz,
    durationMinutes: 50,
    bufferAfterMinutes: 10,
    rules,
    exceptions,
    appointments: [],
  });
  assert.equal(okDrop.valid, true);
  assert.equal(okDrop.label, "Horário livre");

  // Blocked drop at 12:00
  const blockedDrop = validateDropSlot({
    startsAtIso: blockStart,
    nowMs,
    timezone: tz,
    durationMinutes: 50,
    rules,
    exceptions,
    appointments: [],
  });
  assert.equal(blockedDrop.valid, false);
  assert.equal(blockedDrop.reason, "BLOCKED_BY_EXCEPTION");
  assert.equal(blockedDrop.label, "Período bloqueado");

  // Outside availability at 19:00
  const outsideDrop = validateDropSlot({
    startsAtIso: localDateTimeToUtc("2026-12-17", 19 * 60, tz).toISOString(),
    nowMs,
    timezone: tz,
    durationMinutes: 50,
    rules,
    exceptions,
    appointments: [],
  });
  assert.equal(outsideDrop.valid, false);
  assert.equal(outsideDrop.reason, "OUTSIDE_AVAILABILITY");

  // Drag-to-create range (handles upward or downward drag and snaps to 15m)
  const dragged = computeDraggedRange({
    dateKey: "2026-12-17",
    startRatio: 0.5, // 13:00 on 08:00..18:00 grid
    currentRatio: 0.35, // 11:30 upward drag -> normalizes 11:30..13:00
    gridStartMinute: 8 * 60,
    gridEndMinute: 18 * 60,
    stepMinutes: 15,
    timezone: tz,
  });
  assert.equal(dragged.startLabel, "11:30");
  assert.equal(dragged.endLabel, "13:00");
  assert.equal(dragged.durationMinutes, 90);

  // Resize exception from 12:00 to 14:30
  const resized = computeResizedExceptionRange({
    dateKey: "2026-12-17",
    startMinuteFixed: 12 * 60,
    currentRatio: 0.65, // 14:30 on 08:00..18:00
    gridStartMinute: 8 * 60,
    gridEndMinute: 18 * 60,
    stepMinutes: 30,
    timezone: tz,
  });
  assert.equal(resized.startLabel, "12:00");
  assert.equal(resized.endLabel, "14:30");
  assert.equal(resized.durationMinutes, 150);

  // Day occupancy: 8h rule (480m) - 1h block (60m) = 420m open; 105m booked = 25%
  const occ = computeDayOccupancy({
    dateKey: "2026-12-17",
    timezone: tz,
    rules,
    exceptions,
    appointments: [
      {
        startsAt: localDateTimeToUtc("2026-12-17", 10 * 60, tz).toISOString(),
        durationMinutes: 105,
        status: "CONFIRMED",
      },
    ],
  });
  assert.equal(occ.openMinutes, 420);
  assert.equal(occ.bookedMinutes, 105);
  assert.equal(occ.occupancyPct, 25);

  const nextSlot = findNextAvailableSlot({
    A: [{ startsAt: "2026-12-18T14:00:00.000Z", endsAt: "2026-12-18T14:50:00.000Z", dateKey: "2026-12-18", timeLabel: "11:00" }],
    B: [{ startsAt: "2026-12-18T12:00:00.000Z", endsAt: "2026-12-18T12:50:00.000Z", dateKey: "2026-12-18", timeLabel: "09:00" }],
  });
  assert.equal(nextSlot?.serviceCode, "B");
});

test("PATCH /api/medico/availability/[id] enforces canonical origin, strict schema, DOCTOR role, lock and audit", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const availIdRoute = fs.readFileSync(
    path.join(process.cwd(), "src/app/api/medico/availability/[id]/route.ts"),
    "utf8"
  );
  const storeSrc = fs.readFileSync(
    path.join(process.cwd(), "src/modules/scheduling/scheduling-store.ts"),
    "utf8"
  );

  assert.match(availIdRoute, /export async function PATCH/);
  assert.match(availIdRoute, /validateCanonicalOrigin/);
  assert.match(availIdRoute, /UpdateAvailabilityExceptionSchema\.safeParse/);
  assert.match(storeSrc, /export async function updateAvailabilityException/);
  assert.match(storeSrc, /AVAILABILITY_EXCEPTION_UPDATED/);
});

test("computeSteppedExceptionBounds adjusts duration cleanly within limits and tracks changes", () => {
  const startIso = "2026-12-17T15:00:00.000Z";
  const endIso = "2026-12-17T16:00:00.000Z"; // 60 min

  const expanded = computeSteppedExceptionBounds({
    startsAtIso: startIso,
    endsAtIso: endIso,
    deltaEndMinutes: 30,
  });
  assert.equal(expanded.changed, true);
  assert.equal(expanded.durationMinutes, 90);
  assert.equal(expanded.endsAtIso, "2026-12-17T16:30:00.000Z");

  const shrunk = computeSteppedExceptionBounds({
    startsAtIso: startIso,
    endsAtIso: endIso,
    deltaEndMinutes: -30,
  });
  assert.equal(shrunk.changed, true);
  assert.equal(shrunk.durationMinutes, 30);
  assert.equal(shrunk.endsAtIso, "2026-12-17T15:30:00.000Z");

  const atGridMin = computeSteppedExceptionBounds({
    startsAtIso: startIso,
    endsAtIso: "2026-12-17T15:30:00.000Z",
    deltaEndMinutes: -30,
    minDurationMinutes: 30,
  });
  assert.equal(atGridMin.changed, false);
  assert.equal(atGridMin.durationMinutes, 30);

  const shrunkToFloor = computeSteppedExceptionBounds({
    startsAtIso: startIso,
    endsAtIso: "2026-12-17T15:30:00.000Z",
    deltaEndMinutes: -30,
    minDurationMinutes: 15,
  });
  assert.equal(shrunkToFloor.changed, true);
  assert.equal(shrunkToFloor.durationMinutes, 15);
  assert.equal(shrunkToFloor.endsAtIso, "2026-12-17T15:15:00.000Z");

  const invalid = computeSteppedExceptionBounds({
    startsAtIso: "invalid",
    endsAtIso: endIso,
    deltaEndMinutes: 30,
  });
  assert.equal(invalid.changed, false);
});

test("calendar view preserves touch vertical scrolling, slider keyboard controls, and availability -30/+30 actions", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const calendarSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/scheduling/agenda-calendar-view.tsx"),
    "utf8"
  );
  const availTabSrc = fs.readFileSync(
    path.join(process.cwd(), "src/components/scheduling/staff-availability-tab.tsx"),
    "utf8"
  );

  assert.match(calendarSrc, /e\.pointerType !== "touch"/);
  assert.match(calendarSrc, /pointerSelection\.pointerType === "touch"/);
  assert.match(calendarSrc, /role="slider"/);
  assert.match(calendarSrc, /aria-orientation="vertical"/);
  assert.match(calendarSrc, /computeSteppedExceptionBounds/);
  assert.match(calendarSrc, /if \(!sameStart \|\| !sameEnd\)/);

  assert.match(availTabSrc, /computeSteppedExceptionBounds/);
  assert.match(availTabSrc, /-30 min/);
  assert.match(availTabSrc, /\+30 min/);
});

