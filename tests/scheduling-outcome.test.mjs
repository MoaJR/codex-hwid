import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  APPOINTMENT_OUTCOMES,
  APPOINTMENT_STATUSES,
  canRecordAppointmentOutcome,
  evaluateAppointmentOutcomeTransition,
  filterStaffAppointments,
  PATIENT_APPOINTMENT_STATUS_META,
  STAFF_APPOINTMENT_STATUS_META,
  summarizeAppointmentStatuses,
} from "../src/modules/scheduling/outcomes.mjs";

const ROOT = process.cwd();

test("appointment outcome RBAC: DOCTOR and SECRETARY can transition started CONFIRMED appointments; ADMIN, PATIENT, and anonymous are denied", () => {
  const now = new Date("2026-12-16T15:00:00.000Z");
  const startedAppt = {
    status: APPOINTMENT_STATUSES.CONFIRMED,
    version: 2,
    startsAt: new Date("2026-12-16T14:00:00.000Z"),
    doctorUserId: "doc-1",
  };

  const titular = { userId: "doc-1", roles: ["DOCTOR", "ADMIN"] };
  const secretary = { userId: "sec-1", roles: ["SECRETARY"] };
  const isolatedAdmin = { userId: "adm-1", roles: ["ADMIN"] };
  const patient = { userId: "pat-1", roles: ["PATIENT"] };
  const otherDoctor = { userId: "doc-2", roles: ["DOCTOR"] };

  assert.deepEqual(
    evaluateAppointmentOutcomeTransition(
      titular,
      startedAppt,
      APPOINTMENT_OUTCOMES.COMPLETED,
      2,
      now
    ),
    {
      ok: true,
      code: "ALLOWED",
      nextStatus: "COMPLETED",
      eventKind: "COMPLETED",
      auditAction: "APPOINTMENT_COMPLETED",
    }
  );

  assert.deepEqual(
    evaluateAppointmentOutcomeTransition(
      secretary,
      startedAppt,
      APPOINTMENT_OUTCOMES.NO_SHOW,
      2,
      now
    ),
    {
      ok: true,
      code: "ALLOWED",
      nextStatus: "NO_SHOW",
      eventKind: "NO_SHOW",
      auditAction: "APPOINTMENT_NO_SHOW",
    }
  );

  // Exact boundary: startsAt === now is eligible
  assert.equal(
    evaluateAppointmentOutcomeTransition(
      titular,
      { ...startedAppt, startsAt: now },
      APPOINTMENT_OUTCOMES.COMPLETED,
      2,
      now
    ).ok,
    true
  );

  // Denials
  for (const deniedActor of [null, { userId: "", roles: ["DOCTOR"] }, isolatedAdmin, patient, otherDoctor]) {
    assert.deepEqual(
      evaluateAppointmentOutcomeTransition(
        deniedActor,
        startedAppt,
        APPOINTMENT_OUTCOMES.COMPLETED,
        2,
        now
      ),
      { ok: false, code: "FORBIDDEN" }
    );
  }
});

test("appointment outcome transition enforces startsAt <= now, CONFIRMED status, optimistic version, and valid target status", () => {
  const now = new Date("2026-12-16T15:00:00.000Z");
  const titular = { userId: "doc-1", roles: ["DOCTOR", "ADMIN"] };
  const baseStarted = {
    status: APPOINTMENT_STATUSES.CONFIRMED,
    version: 3,
    startsAt: new Date("2026-12-16T14:30:00.000Z"),
    doctorUserId: "doc-1",
  };

  // Future appointment cannot be marked COMPLETED or NO_SHOW
  assert.deepEqual(
    evaluateAppointmentOutcomeTransition(
      titular,
      { ...baseStarted, startsAt: new Date("2026-12-16T15:00:01.000Z") },
      APPOINTMENT_OUTCOMES.COMPLETED,
      3,
      now
    ),
    { ok: false, code: "APPOINTMENT_NOT_STARTED" }
  );
  assert.equal(
    canRecordAppointmentOutcome(
      { status: APPOINTMENT_STATUSES.CONFIRMED, startsAt: new Date("2026-12-16T15:00:01.000Z") },
      now
    ),
    false
  );
  assert.equal(canRecordAppointmentOutcome(baseStarted, now), true);

  // Optimistic concurrency version mismatch
  assert.deepEqual(
    evaluateAppointmentOutcomeTransition(
      titular,
      baseStarted,
      APPOINTMENT_OUTCOMES.COMPLETED,
      2,
      now
    ),
    { ok: false, code: "VERSION_CONFLICT" }
  );

  // Non-CONFIRMED appointments cannot transition
  for (const terminalStatus of [
    APPOINTMENT_STATUSES.CANCELLED,
    APPOINTMENT_STATUSES.COMPLETED,
    APPOINTMENT_STATUSES.NO_SHOW,
  ]) {
    assert.deepEqual(
      evaluateAppointmentOutcomeTransition(
        titular,
        { ...baseStarted, status: terminalStatus },
        APPOINTMENT_OUTCOMES.COMPLETED,
        3,
        now
      ),
      { ok: false, code: "INVALID_STATUS_TRANSITION" }
    );
    assert.equal(
      canRecordAppointmentOutcome({ status: terminalStatus, startsAt: baseStarted.startsAt }, now),
      false
    );
  }

  // Invalid target outcomes rejected
  for (const invalidTarget of ["CANCELLED", "CONFIRMED", "UNKNOWN"]) {
    assert.deepEqual(
      evaluateAppointmentOutcomeTransition(titular, baseStarted, invalidTarget, 3, now),
      { ok: false, code: "INVALID_TARGET_STATUS" }
    );
  }
});

test("summarizeAppointmentStatuses and filterStaffAppointments cover all 4 AppointmentStatus states, modality, and accent-insensitive search", () => {
  const sample = [
    {
      id: "1",
      patientName: "Joana D'Arc",
      serviceLabel: "Primeira consulta presencial",
      serviceCode: "primeira-consulta-presencial",
      modality: "IN_PERSON",
      status: "CONFIRMED",
    },
    {
      id: "2",
      patientName: "Carlos Eduardo",
      serviceLabel: "Consulta de seguimento online (telemedicina)",
      serviceCode: "seguimento-online",
      modality: "ONLINE",
      status: "COMPLETED",
    },
    {
      id: "3",
      patientName: "Helena Beatriz",
      serviceLabel: "Consulta de seguimento presencial",
      serviceCode: "seguimento-presencial",
      modality: "IN_PERSON",
      status: "NO_SHOW",
    },
    {
      id: "4",
      patientName: "Marcos Antônio",
      serviceLabel: "Primeira consulta online (telemedicina)",
      serviceCode: "primeira-consulta-online",
      modality: "ONLINE",
      status: "CANCELLED",
    },
  ];

  assert.deepEqual(summarizeAppointmentStatuses(sample), {
    total: 4,
    CONFIRMED: 1,
    COMPLETED: 1,
    NO_SHOW: 1,
    CANCELLED: 1,
  });

  assert.deepEqual(
    filterStaffAppointments(sample, { status: "COMPLETED" }).map((a) => a.id),
    ["2"]
  );
  assert.deepEqual(
    filterStaffAppointments(sample, { status: "NO_SHOW" }).map((a) => a.id),
    ["3"]
  );
  assert.deepEqual(
    filterStaffAppointments(sample, { status: "CONFIRMED", modality: "IN_PERSON" }).map((a) => a.id),
    ["1"]
  );
  assert.deepEqual(
    filterStaffAppointments(sample, { query: "concluida" }).map((a) => a.id),
    ["2"]
  );
  assert.deepEqual(
    filterStaffAppointments(sample, { query: "antonio" }).map((a) => a.id),
    ["4"]
  );

  for (const status of Object.values(APPOINTMENT_STATUSES)) {
    assert.ok(STAFF_APPOINTMENT_STATUS_META[status]?.label);
    assert.ok(STAFF_APPOINTMENT_STATUS_META[status]?.badgeClass);
    assert.ok(PATIENT_APPOINTMENT_STATUS_META[status]?.label);
    assert.ok(PATIENT_APPOINTMENT_STATUS_META[status]?.badgeClass);
  }
});

test("outcome API route, cancel guard, store transaction, migration, and UI components honor security & audit contracts", () => {
  const outcomeRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/medico/appointments/[id]/outcome/route.ts"),
    "utf8"
  );
  const cancelRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/medico/appointments/[id]/cancel/route.ts"),
    "utf8"
  );
  const store = fs.readFileSync(
    path.join(ROOT, "src/modules/scheduling/scheduling-store.ts"),
    "utf8"
  );
  const staffUi = fs.readFileSync(
    path.join(ROOT, "src/components/scheduling/staff-agenda-workspace.tsx"),
    "utf8"
  );
  const patientUi = fs.readFileSync(
    path.join(ROOT, "src/components/scheduling/patient-portal-workspace.tsx"),
    "utf8"
  );
  const schema = fs.readFileSync(path.join(ROOT, "prisma/schema.prisma"), "utf8");
  const migration = fs.readFileSync(
    path.join(
      ROOT,
      "prisma/migrations/20261216180000_add_appointment_outcome_events/migration.sql"
    ),
    "utf8"
  );

  // API boundary checks
  assert.match(outcomeRoute, /validateCanonicalOrigin/);
  assert.match(outcomeRoute, /getVerifiedActor/);
  assert.match(outcomeRoute, /readBoundedJson/);
  assert.match(outcomeRoute, /RecordAppointmentOutcomeSchema/);
  assert.match(outcomeRoute, /consumeApiRateLimit/);
  assert.match(outcomeRoute, /recordStaffAppointmentOutcome/);
  assert.match(outcomeRoute, /VERSION_CONFLICT/);
  assert.match(outcomeRoute, /APPOINTMENT_NOT_STARTED/);
  assert.match(outcomeRoute, /INVALID_STATUS_TRANSITION/);
  assert.match(cancelRoute, /CANNOT_CANCEL/);

  // Store transaction & audit invariants
  assert.match(store, /evaluateAppointmentOutcomeTransition/);
  assert.match(store, /pg_advisory_xact_lock/);
  assert.match(store, /version:\s*\{\s*increment:\s*1\s*\}/);
  assert.match(store, /recordAuditEvent/);
  assert.match(store, /if \(existing\.status !== "CONFIRMED"\)[\s\S]*CANNOT_CANCEL/);

  // Migration & schema enum parity
  assert.match(schema, /enum AppointmentEventKind[\s\S]*COMPLETED[\s\S]*NO_SHOW/);
  assert.match(migration, /ALTER TYPE "AppointmentEventKind" ADD VALUE IF NOT EXISTS 'COMPLETED'/);
  assert.match(migration, /ALTER TYPE "AppointmentEventKind" ADD VALUE IF NOT EXISTS 'NO_SHOW'/);

  // UI renders all statuses & outcome actions cleanly
  assert.match(staffUi, /STAFF_APPOINTMENT_STATUS_META/);
  assert.match(staffUi, /Marcar concluída/);
  assert.match(staffUi, /Não compareceu/);
  assert.match(staffUi, /Confirmar conclusão/);
  assert.match(staffUi, /Confirmar não comparecimento/);
  assert.match(patientUi, /PATIENT_APPOINTMENT_STATUS_META/);
});
