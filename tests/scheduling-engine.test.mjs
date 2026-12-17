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
import {
  APPOINTMENT_OUTCOMES,
  APPOINTMENT_STATUSES,
  canRecordAppointmentOutcome,
  evaluateAppointmentOutcomeTransition,
  evaluateStaffCancelTransition,
  getPatientHistoryStatusMeta,
  getStaffAppointmentStatusMeta,
} from "../src/modules/scheduling/outcomes.mjs";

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

test("outcome state machine enforces started timestamp, optimistic version, finality, and cancellation locks", () => {
  const startedAt = new Date("2026-12-21T12:00:00.000Z");
  const afterStart = new Date("2026-12-21T12:05:00.000Z");
  const beforeStart = new Date("2026-12-21T11:59:59.000Z");

  // Allowed transitions for started CONFIRMED appointment
  assert.deepEqual(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.CONFIRMED,
      targetStatus: APPOINTMENT_OUTCOMES.COMPLETED,
      expectedVersion: 1,
      actualVersion: 1,
      startsAtUtc: startedAt,
      nowUtc: afterStart,
    }),
    {
      ok: true,
      eventKind: "COMPLETED",
      auditAction: "APPOINTMENT_COMPLETED",
    }
  );

  assert.deepEqual(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.CONFIRMED,
      targetStatus: APPOINTMENT_OUTCOMES.NO_SHOW,
      expectedVersion: 2,
      actualVersion: 2,
      startsAtUtc: startedAt,
      nowUtc: startedAt, // Exact start minute is allowed
    }),
    {
      ok: true,
      eventKind: "NO_SHOW",
      auditAction: "APPOINTMENT_NO_SHOW",
    }
  );

  // Rejections
  assert.equal(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.CONFIRMED,
      targetStatus: APPOINTMENT_OUTCOMES.COMPLETED,
      expectedVersion: 1,
      actualVersion: 1,
      startsAtUtc: startedAt,
      nowUtc: beforeStart,
    }).code,
    "APPOINTMENT_NOT_STARTED"
  );

  assert.equal(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.CONFIRMED,
      targetStatus: APPOINTMENT_OUTCOMES.COMPLETED,
      expectedVersion: 1,
      actualVersion: 2,
      startsAtUtc: startedAt,
      nowUtc: afterStart,
    }).code,
    "VERSION_CONFLICT"
  );

  assert.equal(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.CANCELLED,
      targetStatus: APPOINTMENT_OUTCOMES.COMPLETED,
      expectedVersion: 2,
      actualVersion: 2,
      startsAtUtc: startedAt,
      nowUtc: afterStart,
    }).code,
    "INVALID_STATUS"
  );

  assert.equal(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.COMPLETED,
      targetStatus: APPOINTMENT_OUTCOMES.NO_SHOW,
      expectedVersion: 2,
      actualVersion: 2,
      startsAtUtc: startedAt,
      nowUtc: afterStart,
    }).code,
    "ALREADY_FINALIZED"
  );

  assert.equal(
    evaluateAppointmentOutcomeTransition({
      currentStatus: APPOINTMENT_STATUSES.CONFIRMED,
      targetStatus: "CONFIRMED",
      expectedVersion: 1,
      actualVersion: 1,
      startsAtUtc: startedAt,
      nowUtc: afterStart,
    }).code,
    "INVALID_OUTCOME"
  );

  // Staff cancel preserves CANCELLED idempotency and forbids cancelling COMPLETED / NO_SHOW
  assert.deepEqual(evaluateStaffCancelTransition(APPOINTMENT_STATUSES.CANCELLED), {
    ok: true,
    alreadyCancelled: true,
  });
  assert.deepEqual(evaluateStaffCancelTransition(APPOINTMENT_STATUSES.CONFIRMED), {
    ok: true,
    alreadyCancelled: false,
  });
  assert.equal(
    evaluateStaffCancelTransition(APPOINTMENT_STATUSES.COMPLETED).code,
    "APPOINTMENT_FINALIZED"
  );
  assert.equal(
    evaluateStaffCancelTransition(APPOINTMENT_STATUSES.NO_SHOW).code,
    "APPOINTMENT_FINALIZED"
  );

  // UI helpers & patient history status accuracy
  assert.equal(
    canRecordAppointmentOutcome("CONFIRMED", startedAt.toISOString(), afterStart.getTime()),
    true
  );
  assert.equal(
    canRecordAppointmentOutcome("CONFIRMED", startedAt.toISOString(), beforeStart.getTime()),
    false
  );
  assert.equal(
    canRecordAppointmentOutcome("COMPLETED", startedAt.toISOString(), afterStart.getTime()),
    false
  );

  assert.equal(getStaffAppointmentStatusMeta("COMPLETED").label, "Concluída");
  assert.equal(getStaffAppointmentStatusMeta("NO_SHOW").label, "Não compareceu");
  assert.equal(getPatientHistoryStatusMeta("COMPLETED").label, "Concluído");
  assert.equal(getPatientHistoryStatusMeta("NO_SHOW").label, "Ausência registrada");
  assert.equal(getPatientHistoryStatusMeta("CONFIRMED").label, "Aguardando registro");
});

test("security guards on scheduling & patient pages: server-only guards, strict outcome API contract, and zero client patientId parameter", () => {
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
  const outcomeRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/medico/appointments/[id]/outcome/route.ts"),
    "utf8"
  );
  const schedulingSchemas = fs.readFileSync(
    path.join(ROOT, "src/modules/scheduling/schemas.ts"),
    "utf8"
  );
  const schedulingStore = fs.readFileSync(
    path.join(ROOT, "src/modules/scheduling/scheduling-store.ts"),
    "utf8"
  );

  assert.match(agendaPage, /requireSchedulingPage/);
  assert.match(acompPage, /requirePatientPage/);
  assert.doesNotMatch(patientReqRoute, /patientId/);
  // CreatePatientAppointmentRequestSchema only accepts serviceCode and startsAt (no motive, no patientId)
  const patientSchemaBlock =
    schedulingSchemas.split("CreatePatientAppointmentRequestSchema")[1]?.split("AppointmentOutcomeSchema")[0] ?? "";
  assert.doesNotMatch(patientSchemaBlock, /patientId|reason|motivo|notes/i);

  // Outcome API contract: origin, session, strict Zod, rate limit, transactional lock + event + audit
  assert.match(outcomeRoute, /validateCanonicalOrigin/);
  assert.match(outcomeRoute, /getVerifiedActor/);
  assert.match(outcomeRoute, /readBoundedJson/);
  assert.match(outcomeRoute, /consumeApiRateLimit/);
  assert.match(outcomeRoute, /AppointmentOutcomeSchema/);
  assert.match(schedulingSchemas, /AppointmentOutcomeSchema[\s\S]*\.strict\(\)/);
  assert.match(schedulingStore, /recordStaffAppointmentOutcome[\s\S]*pg_advisory_xact_lock[\s\S]*recordAuditEvent/);

  // Reschedule distinguishes finalized and non-confirmed appointments instead of masquerading as SLOT_CONFLICT
  const appointmentPatchRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/medico/appointments/[id]/route.ts"),
    "utf8"
  );
  assert.match(
    schedulingStore,
    /rescheduleStaffAppointment[\s\S]*APPOINTMENT_FINALIZED[\s\S]*INVALID_STATUS/
  );
  assert.match(appointmentPatchRoute, /APPOINTMENT_FINALIZED/);
  assert.match(appointmentPatchRoute, /INVALID_STATUS/);

  // Dynamic GET route handlers opt out of Next static caching
  for (const relRoute of [
    "src/app/api/medico/agenda/route.ts",
    "src/app/api/medico/appointment-requests/route.ts",
    "src/app/api/articles/route.ts",
    "src/app/api/admin/articles/route.ts",
    "src/app/api/admin/articles/[id]/route.ts",
  ]) {
    const src = fs.readFileSync(path.join(ROOT, relRoute), "utf8");
    assert.match(src, /export const dynamic = "force-dynamic";/, `Missing force-dynamic in ${relRoute}`);
  }

  // Staff workspace & dialogs expose inline patient provisioning validation & filter reset action
  const staffWorkspace = [
    fs.readFileSync(
      path.join(ROOT, "src/components/scheduling/staff-agenda-workspace.tsx"),
      "utf8"
    ),
    fs.readFileSync(
      path.join(ROOT, "src/components/scheduling/staff-agenda-dialogs.tsx"),
      "utf8"
    ),
  ].join("\n");
  assert.match(staffWorkspace, /id="novo-paciente-erro"/);
  assert.match(staffWorkspace, /Limpar filtros/);
});

test("patient booking guards block overlapping own appointments and scheduling read APIs force dynamic", () => {
  const schedulingStore = fs.readFileSync(
    path.join(ROOT, "src/modules/scheduling/scheduling-store.ts"),
    "utf8"
  );

  // Patient slot listing excludes windows overlapping own active appointments
  assert.match(
    schedulingStore,
    /getPatientPortalSchedulingView[\s\S]*patientBusyWindows[\s\S]*intervalsOverlap/
  );
  // Patient request creation verifies patientId own active appointments and rejects SLOT_CONFLICT
  assert.match(
    schedulingStore,
    /createPatientAppointmentRequest[\s\S]*patientId:\s*patient\.id[\s\S]*overlapsOwnAppointment[\s\S]*SLOT_CONFLICT/
  );

  for (const relPath of [
    "src/app/api/medico/agenda/route.ts",
    "src/app/api/medico/appointment-requests/route.ts",
  ]) {
    const content = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    assert.match(
      content,
      /export\s+const\s+dynamic\s*=\s*"force-dynamic"/,
      `Expected force-dynamic export in ${relPath}`
    );
  }
});
