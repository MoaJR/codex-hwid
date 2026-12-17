import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";
import {
  assertLocalBaseUrl,
  createCookieClient,
  loadFictitiousAccounts,
} from "./lib/local-e2e.mjs";
import { computeAppointmentBounds } from "../src/modules/scheduling/availability.mjs";

loadLocalEnvFile();

export function parseSchedulingE2eArgs(argv) {
  let confirm = null;
  let baseUrl =
    process.env.E2E_BASE_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--confirm") {
      confirm = argv[i + 1] ?? null;
      i += 1;
    } else if (arg === "--base-url") {
      baseUrl = argv[i + 1] ?? "";
      i += 1;
    } else {
      throw new Error(`UNKNOWN_ARG:${arg}`);
    }
  }

  if (confirm !== "E2E") {
    throw new Error("E2E_CONFIRM_REQUIRED");
  }

  return { origin: assertLocalBaseUrl(baseUrl) };
}

async function seedTwoPastConfirmedAppointments(patientId, serviceCode) {
  assertLocalDatabaseUrl();
  const prisma = new PrismaClient({ log: [] });
  try {
    const doctor = await prisma.doctor.findFirst({
      select: { id: true, timezone: true },
    });
    if (!doctor) return [];

    const [patient, service] = await Promise.all([
      prisma.patient.findUnique({
        where: { id: patientId },
        select: { id: true, userId: true },
      }),
      prisma.appointmentService.findUnique({
        where: { doctorId_code: { doctorId: doctor.id, code: serviceCode } },
      }),
    ]);
    if (!patient || !service) return [];

    const createdIds = [];
    const nowMs = Date.now();
    // Round down to clean UTC minute in the past so UI labels match exact HH:MM
    const baseMs = Math.floor(nowMs / 60_000) * 60_000;

    for (let minsAgo = 75; minsAgo <= 13 * 24 * 60 && createdIds.length < 2; minsAgo += 45) {
      const candidateStart = new Date(baseMs - minsAgo * 60_000);
      const bounds = computeAppointmentBounds(candidateStart, service);

      const conflict = await prisma.appointment.findFirst({
        where: {
          status: { not: "CANCELLED" },
          OR: [
            {
              doctorId: doctor.id,
              blockedUntil: { gt: bounds.blockedFrom },
              blockedFrom: { lt: bounds.blockedUntil },
            },
            {
              patientId: patient.id,
              endsAt: { gt: bounds.startsAt },
              startsAt: { lt: bounds.endsAt },
            },
          ],
        },
        select: { id: true },
      });

      if (conflict) continue;

      const created = await prisma.appointment.create({
        data: {
          doctorId: doctor.id,
          patientId: patient.id,
          serviceId: service.id,
          serviceCode: service.code,
          serviceLabel: service.label,
          modality: service.modality,
          durationMinutes: service.durationMinutes,
          bufferBeforeMinutes: service.bufferBeforeMinutes,
          bufferAfterMinutes: service.bufferAfterMinutes,
          startsAt: bounds.startsAt,
          endsAt: bounds.endsAt,
          blockedFrom: bounds.blockedFrom,
          blockedUntil: bounds.blockedUntil,
          timezone: doctor.timezone,
          status: "CONFIRMED",
          version: 1,
          idempotencyKey: `e2e-past-${crypto.randomUUID()}`,
          events: {
            create: {
              kind: "CREATED",
              toStartsAt: bounds.startsAt,
              toEndsAt: bounds.endsAt,
            },
          },
        },
        select: { id: true },
      });
      createdIds.push(created.id);
    }

    return createdIds;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function main() {
  let parsed;
  try {
    parsed = parseSchedulingE2eArgs(process.argv.slice(2));
  } catch (err) {
    console.log(JSON.stringify({ status: "refused", reason: err.message }));
    process.exit(1);
  }

  const accounts = loadFictitiousAccounts();
  if (!accounts?.titular || !accounts?.secretary || !accounts?.patient) {
    console.log(JSON.stringify({ status: "refused", reason: "FICTITIOUS_ACCOUNTS_MISSING" }));
    process.exit(1);
  }

  const checks = {
    doctorLogin: false,
    workspaceLoaded: false,
    patientAvailable: false,
    ruleReady: false,
    slotOptions: false,
    appointmentCreated: false,
    createReplayIdempotent: false,
    slotHeldAfterCreate: false,
    createConflictRejected: false,
    rescheduled: false,
    staleRescheduleRejected: false,
    outcomeBeforeStartRejected: false,
    cancelled: false,
    cancelIsIdempotent: false,
    slotReleasedAfterCancel: false,
    patientAgendaDenied: false,
    patientAvailabilityDenied: false,
    secretaryWorkspaceAllowed: false,
    secretaryAvailabilityDenied: false,
    patientOutcomeDenied: false,
    outcomeStaleVersionRejected: false,
    completedOutcomeRecorded: false,
    finalizedOutcomeLocked: false,
    finalizedCancelRejected: false,
    noShowOutcomeRecorded: false,
    outcomesVisibleInWorkspace: false,
    ruleCleaned: false,
  };

  const docClient = createCookieClient(parsed.origin);
  const secClient = createCookieClient(parsed.origin);
  const patClient = createCookieClient(parsed.origin);

  let createdRuleId = null;
  let createdApptId = null;

  try {
    const docLogin = await docClient.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: accounts.titular.email, password: accounts.titular.password },
      retryOn429: true,
    });
    checks.doctorLogin = docLogin.status === 200;

    const ws1Res = await docClient.request("/api/medico/agenda", { method: "GET" });
    const ws1Json = await ws1Res.json().catch(() => null);
    checks.workspaceLoaded = ws1Res.status === 200 && ws1Json?.ok === true;

    const targetPatient = ws1Json?.workspace?.patients?.[0];
    const targetService = ws1Json?.workspace?.services?.[0];
    checks.patientAvailable = Boolean(targetPatient?.id && targetService?.code);

    // Choose dayOfWeek = 2 days from now in America/Sao_Paulo so slots are always >24h in future
    const futureProbe = new Date(Date.now() + 2 * 24 * 60 * 60_000);
    const spWeekdayStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
    }).format(futureProbe);
    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const ruleDay = dayMap[spWeekdayStr] ?? 1;

    const ruleRes = await docClient.request("/api/medico/availability", {
      method: "POST",
      body: {
        type: "RULE",
        dayOfWeek: ruleDay,
        startMinute: 9 * 60,
        endMinute: 17 * 60,
      },
    });
    const ruleJson = await ruleRes.json().catch(() => null);
    if (ruleRes.status === 201 && ruleJson?.id) {
      createdRuleId = ruleJson.id;
      checks.ruleReady = true;
    }

    const ws2Res = await docClient.request("/api/medico/agenda", { method: "GET" });
    const ws2Json = await ws2Res.json().catch(() => null);
    const slots = ws2Json?.workspace?.slotsByService?.[targetService.code] ?? [];
    checks.slotOptions = slots.length >= 3;

    if (checks.slotOptions && checks.patientAvailable) {
      const slotA = slots[0].startsAt;
      const slotB = slots[slots.length - 1].startsAt;
      const idemKey = crypto.randomUUID();

      const createRes = await docClient.request("/api/medico/appointments", {
        method: "POST",
        extraHeaders: { "Idempotency-Key": idemKey },
        body: {
          patientId: targetPatient.id,
          serviceCode: targetService.code,
          startsAt: slotA,
        },
      });
      const createJson = await createRes.json().catch(() => null);
      if (createRes.status === 201 && createJson?.appointment?.id) {
        createdApptId = createJson.appointment.id;
        checks.appointmentCreated = true;
      }

      // Idempotent replay with same Idempotency-Key
      const replayRes = await docClient.request("/api/medico/appointments", {
        method: "POST",
        extraHeaders: { "Idempotency-Key": idemKey },
        body: {
          patientId: targetPatient.id,
          serviceCode: targetService.code,
          startsAt: slotA,
        },
      });
      const replayJson = await replayRes.json().catch(() => null);
      checks.createReplayIdempotent =
        replayRes.status === 200 &&
        replayJson?.replayed === true &&
        replayJson?.appointment?.id === createdApptId;

      // Slot A is no longer in available slots
      const wsAfterCreate = await (
        await docClient.request("/api/medico/agenda", { method: "GET" })
      ).json();
      const slotsAfterCreate =
        wsAfterCreate?.workspace?.slotsByService?.[targetService.code] ?? [];
      checks.slotHeldAfterCreate = !slotsAfterCreate.some((s) => s.startsAt === slotA);

      // Overlapping create with a fresh Idempotency-Key returns 409
      const conflictRes = await docClient.request("/api/medico/appointments", {
        method: "POST",
        extraHeaders: { "Idempotency-Key": crypto.randomUUID() },
        body: {
          patientId: targetPatient.id,
          serviceCode: targetService.code,
          startsAt: slotA,
        },
      });
      checks.createConflictRejected = conflictRes.status === 409;

      // Reschedule to slotB with version=1
      const reschedRes = await docClient.request(
        `/api/medico/appointments/${createdApptId}`,
        {
          method: "PATCH",
          body: { startsAt: slotB, version: 1 },
        }
      );
      const reschedJson = await reschedRes.json().catch(() => null);
      checks.rescheduled =
        reschedRes.status === 200 && reschedJson?.appointment?.version === 2;

      // Stale version=1 reschedule rejected with 409
      const staleRes = await docClient.request(
        `/api/medico/appointments/${createdApptId}`,
        {
          method: "PATCH",
          body: { startsAt: slotA, version: 1 },
        }
      );
      checks.staleRescheduleRejected = staleRes.status === 409;

      // Future appointment cannot be marked COMPLETED/NO_SHOW before startsAt (409)
      const preStartOutcomeRes = await docClient.request(
        `/api/medico/appointments/${createdApptId}/outcome`,
        {
          method: "POST",
          body: { status: "COMPLETED", version: 2 },
        }
      );
      checks.outcomeBeforeStartRejected = preStartOutcomeRes.status === 409;

      // Cancel appointment
      const cancelRes = await docClient.request(
        `/api/medico/appointments/${createdApptId}/cancel`,
        {
          method: "POST",
          body: {},
        }
      );
      const cancelJson = await cancelRes.json().catch(() => null);
      checks.cancelled =
        cancelRes.status === 200 && cancelJson?.appointment?.status === "CANCELLED";

      // Repeat cancel is idempotent (200, same version)
      const cancelAgainRes = await docClient.request(
        `/api/medico/appointments/${createdApptId}/cancel`,
        {
          method: "POST",
          body: {},
        }
      );
      const cancelAgainJson = await cancelAgainRes.json().catch(() => null);
      checks.cancelIsIdempotent =
        cancelAgainRes.status === 200 &&
        cancelAgainJson?.alreadyCancelled === true &&
        cancelAgainJson?.appointment?.version === cancelJson?.appointment?.version;

      createdApptId = null;

      // Slot B released back into available slots
      const wsAfterCancel = await (
        await docClient.request("/api/medico/agenda", { method: "GET" })
      ).json();
      const slotsAfterCancel =
        wsAfterCancel?.workspace?.slotsByService?.[targetService.code] ?? [];
      checks.slotReleasedAfterCancel = slotsAfterCancel.some((s) => s.startsAt === slotB);
    }

    // Role isolation: Patient denied staff agenda & availability
    await patClient.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: accounts.patient.email, password: accounts.patient.password },
      retryOn429: true,
    });
    const patAgenda = await patClient.request("/api/medico/agenda", { method: "GET" });
    checks.patientAgendaDenied = patAgenda.status === 403;

    const patAvail = await patClient.request("/api/medico/availability", {
      method: "POST",
      body: { type: "RULE", dayOfWeek: 1, startMinute: 540, endMinute: 600 },
    });
    checks.patientAvailabilityDenied = patAvail.status === 403;

    // Secretary allowed workspace, denied availability rule mutation
    await secClient.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: accounts.secretary.email, password: accounts.secretary.password },
      retryOn429: true,
    });
    const secAgenda = await secClient.request("/api/medico/agenda", { method: "GET" });
    checks.secretaryWorkspaceAllowed = secAgenda.status === 200;

    const secAvail = await secClient.request("/api/medico/availability", {
      method: "POST",
      body: { type: "RULE", dayOfWeek: 1, startMinute: 540, endMinute: 600 },
    });
    checks.secretaryAvailabilityDenied = secAvail.status === 403;

    // Outcome transitions (COMPLETED and NO_SHOW) on past-started local test appointments
    if (checks.patientAvailable) {
      const [pastAppt1, pastAppt2] = await seedTwoPastConfirmedAppointments(
        targetPatient.id,
        targetService.code
      );

      if (pastAppt1 && pastAppt2) {
        const patOutcomeRes = await patClient.request(
          `/api/medico/appointments/${pastAppt1}/outcome`,
          {
            method: "POST",
            body: { status: "COMPLETED", version: 1 },
          }
        );
        checks.patientOutcomeDenied = patOutcomeRes.status === 403;

        const staleOutcomeRes = await secClient.request(
          `/api/medico/appointments/${pastAppt1}/outcome`,
          {
            method: "POST",
            body: { status: "COMPLETED", version: 99 },
          }
        );
        checks.outcomeStaleVersionRejected = staleOutcomeRes.status === 409;

        const completeRes = await secClient.request(
          `/api/medico/appointments/${pastAppt1}/outcome`,
          {
            method: "POST",
            body: { status: "COMPLETED", version: 1 },
          }
        );
        const completeJson = await completeRes.json().catch(() => null);
        checks.completedOutcomeRecorded =
          completeRes.status === 200 &&
          completeJson?.appointment?.status === "COMPLETED" &&
          completeJson?.appointment?.version === 2;

        const finalizedOutcomeRes = await secClient.request(
          `/api/medico/appointments/${pastAppt1}/outcome`,
          {
            method: "POST",
            body: { status: "NO_SHOW", version: 2 },
          }
        );
        checks.finalizedOutcomeLocked = finalizedOutcomeRes.status === 409;

        const finalizedCancelRes = await secClient.request(
          `/api/medico/appointments/${pastAppt1}/cancel`,
          {
            method: "POST",
            body: {},
          }
        );
        checks.finalizedCancelRejected = finalizedCancelRes.status === 409;

        const noShowRes = await docClient.request(
          `/api/medico/appointments/${pastAppt2}/outcome`,
          {
            method: "POST",
            body: { status: "NO_SHOW", version: 1 },
            retryOn429: true,
          }
        );
        const noShowJson = await noShowRes.json().catch(() => null);
        checks.noShowOutcomeRecorded =
          noShowRes.status === 200 &&
          noShowJson?.appointment?.status === "NO_SHOW" &&
          noShowJson?.appointment?.version === 2;

        const wsAfterOutcomes = await (
          await docClient.request("/api/medico/agenda", { method: "GET" })
        ).json();
        const wsAppts = wsAfterOutcomes?.workspace?.appointments ?? [];
        const foundCompleted = wsAppts.find((a) => a.id === pastAppt1);
        const foundNoShow = wsAppts.find((a) => a.id === pastAppt2);
        checks.outcomesVisibleInWorkspace =
          foundCompleted?.status === "COMPLETED" && foundNoShow?.status === "NO_SHOW";
      }
    }
  } finally {
    if (createdApptId) {
      await docClient
        .request(`/api/medico/appointments/${createdApptId}/cancel`, {
          method: "POST",
          body: {},
          retryOn429: true,
        })
        .catch(() => {});
    }
    if (createdRuleId) {
      const delRes = await docClient
        .request(`/api/medico/availability/${createdRuleId}`, {
          method: "DELETE",
          retryOn429: true,
        })
        .catch(() => null);
      checks.ruleCleaned = delRes?.status === 200;
    }
  }

  const failedChecks = Object.entries(checks)
    .filter(([, v]) => !v)
    .map(([k]) => k);

  console.log(
    JSON.stringify(
      {
        status: failedChecks.length === 0 ? "ready" : "failed",
        checks,
        failedChecks,
      },
      null,
      2
    )
  );

  process.exit(failedChecks.length === 0 ? 0 : 1);
}

const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());

if (isMain) {
  main();
}
