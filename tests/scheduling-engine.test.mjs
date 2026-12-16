import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  computeAppointmentBounds,
  computeAvailableSlots,
  intervalsOverlap,
  isSlotAvailableForBooking,
  localDateTimeToUtc,
  utcToLocalParts,
} from "../src/modules/scheduling/availability.mjs";

const ROOT = process.cwd();

test("America/Sao_Paulo <-> UTC conversion is deterministic and exact", () => {
  // 2026-12-21 (Monday) 09:00 in America/Sao_Paulo (UTC-3) => 12:00:00.000Z
  const utc = localDateTimeToUtc("2026-12-21", 9 * 60, "America/Sao_Paulo");
  assert.equal(utc.toISOString(), "2026-12-21T12:00:00.000Z");

  const parts = utcToLocalParts(utc, "America/Sao_Paulo");
  assert.equal(parts.dateKey, "2026-12-21");
  assert.equal(parts.dayOfWeek, 1); // Monday
  assert.equal(parts.minutesFromMidnight, 540);
  assert.equal(parts.timeLabel, "09:00");
});

test("half-open [start, end) intervals allow contiguous slots and reject 1ms overlaps", () => {
  const t0900 = new Date("2026-12-21T12:00:00.000Z");
  const t1000 = new Date("2026-12-21T13:00:00.000Z");
  const t1100 = new Date("2026-12-21T14:00:00.000Z");
  const t0959 = new Date("2026-12-21T12:59:59.999Z");

  assert.equal(intervalsOverlap(t0900, t1000, t1000, t1100), false, "Contiguous allowed");
  assert.equal(intervalsOverlap(t0900, t1000, t0959, t1100), true, "1ms overlap detected");
});

test("slot generator respects weekly rules, after-buffers, BLOCK exceptions, and releases CANCELLED appointments", () => {
  const nowUtc = new Date("2026-12-21T10:00:00.000Z"); // 07:00 SP
  const service = {
    durationMinutes: 50,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 10, // Total blocked window = 60 min
  };

  // Monday 09:00..12:00 SP (540..720)
  const rules = [{ dayOfWeek: 1, startMinute: 540, endMinute: 720, active: true }];

  // Block 11:00..12:00 SP (14:00..15:00Z)
  const exceptions = [
    {
      kind: "BLOCK",
      startsAt: "2026-12-21T14:00:00.000Z",
      endsAt: "2026-12-21T15:00:00.000Z",
    },
  ];

  // Existing CONFIRMED appointment at 09:00..09:50 SP (blocked until 10:00 SP = 13:00Z)
  const confirmedBounds = computeAppointmentBounds(
    new Date("2026-12-21T12:00:00.000Z"),
    service
  );

  const slotsWithConfirmed = computeAvailableSlots({
    nowUtc,
    days: 1,
    timezone: "America/Sao_Paulo",
    service,
    rules,
    exceptions,
    activeAppointments: [
      {
        id: "appt-1",
        status: "CONFIRMED",
        blockedFrom: confirmedBounds.blockedFrom,
        blockedUntil: confirmedBounds.blockedUntil,
      },
    ],
  });

  // 09:00 taken, 09:30 collides with 09:00's blockedUntil (10:00), 10:00..10:50 fits!
  // 10:30..11:20 collides with 11:00 BLOCK exception. So ONLY 10:00 SP (13:00Z) is free!
  assert.deepEqual(
    slotsWithConfirmed.map((s) => s.timeLabel),
    ["10:00"]
  );

  // If appt-1 is CANCELLED, 09:00 and 09:30 return to availability
  const slotsAfterCancel = computeAvailableSlots({
    nowUtc,
    days: 1,
    timezone: "America/Sao_Paulo",
    service,
    rules,
    exceptions,
    activeAppointments: [
      {
        id: "appt-1",
        status: "CANCELLED",
        blockedFrom: confirmedBounds.blockedFrom,
        blockedUntil: confirmedBounds.blockedUntil,
      },
    ],
  });
  assert.deepEqual(
    slotsAfterCancel.map((s) => s.timeLabel),
    ["09:00", "09:30", "10:00"]
  );

  // Past slot is always rejected
  const pastCheck = isSlotAvailableForBooking({
    startsAtUtc: new Date("2026-12-21T09:00:00.000Z"),
    nowUtc,
    timezone: "America/Sao_Paulo",
    service,
    rules,
  });
  assert.equal(pastCheck.available, false);
  assert.equal(pastCheck.reason, "PAST_SLOT");
});

test("security guards on scheduling & patient pages: server-only guards and zero client patientId parameter in patient APIs", () => {
  const agendaPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/agenda/page.tsx"),
    "utf8"
  );
  const acompPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/acompanhamento/page.tsx"),
    "utf8"
  );
  const patientReqRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/paciente/appointment-requests/route.ts"),
    "utf8"
  );
  const schedulingSchemas = fs.readFileSync(
    path.join(ROOT, "src/modules/scheduling/schemas.ts"),
    "utf8"
  );

  assert.match(agendaPage, /requireSchedulingPage/);
  assert.match(acompPage, /requirePatientPage/);
  assert.doesNotMatch(patientReqRoute, /patientId/);
  // CreatePatientAppointmentRequestSchema only accepts serviceCode and startsAt (no motive, no patientId)
  const patientSchemaBlock =
    schedulingSchemas.split("CreatePatientAppointmentRequestSchema")[1] ?? "";
  assert.doesNotMatch(patientSchemaBlock, /patientId|reason|motivo|notes/i);
});
