import crypto from "node:crypto";
import { loadLocalEnvFile } from "./lib/env-loader.mjs";
import {
  assertLocalBaseUrl,
  createCookieClient,
  loadFictitiousAccounts,
} from "./lib/local-e2e.mjs";

loadLocalEnvFile();

async function main() {
  let confirm = null;
  let baseUrl =
    process.env.E2E_BASE_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";

  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === "--confirm") {
      confirm = argv[i + 1] ?? null;
      i += 1;
    } else if (argv[i] === "--base-url") {
      baseUrl = argv[i + 1] ?? "";
      i += 1;
    } else {
      console.log(JSON.stringify({ status: "refused", reason: "UNKNOWN_ARG" }));
      process.exit(1);
    }
  }

  if (confirm !== "E2E") {
    console.log(JSON.stringify({ status: "refused", reason: "E2E_CONFIRM_REQUIRED" }));
    process.exit(1);
  }

  const origin = assertLocalBaseUrl(baseUrl);
  const accounts = loadFictitiousAccounts();
  if (!accounts?.titular || !accounts?.secretary || !accounts?.patient) {
    console.log(JSON.stringify({ status: "refused", reason: "FICTITIOUS_ACCOUNTS_MISSING" }));
    process.exit(1);
  }

  const checks = {
    doctorRuleCreated: false,
    patientLogin: false,
    staffDeniedPatientRequestApi: false,
    requestCreated: false,
    requestReplayIdempotent: false,
    secondPendingRejected: false,
    requestWithdrawn: false,
    secondRequestCreated: false,
    staffQueueContainsRequest: false,
    staffApprovedCreatesAppointment: false,
    patientCancelledOwnAppointment: false,
    ruleCleaned: false,
  };

  const docClient = createCookieClient(origin);
  const secClient = createCookieClient(origin);
  const patClient = createCookieClient(origin);

  let createdRuleId = null;

  try {
    await docClient.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: accounts.titular.email, password: accounts.titular.password },
      retryOn429: true,
    });

    const futureProbe = new Date(Date.now() + 3 * 24 * 60 * 60_000);
    const spWeekdayStr = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Sao_Paulo",
      weekday: "short",
    }).format(futureProbe);
    const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
    const ruleDay = dayMap[spWeekdayStr] ?? 2;

    const ruleRes = await docClient.request("/api/medico/availability", {
      method: "POST",
      body: { type: "RULE", dayOfWeek: ruleDay, startMinute: 9 * 60, endMinute: 16 * 60 },
    });
    const ruleJson = await ruleRes.json().catch(() => null);
    if (ruleRes.status === 201 && ruleJson?.id) {
      createdRuleId = ruleJson.id;
      checks.doctorRuleCreated = true;
    }

    const wsJson = await (
      await docClient.request("/api/medico/agenda", { method: "GET" })
    ).json();
    const svc = wsJson?.workspace?.services?.[0];
    const slots = wsJson?.workspace?.slotsByService?.[svc?.code] ?? [];
    const slot1 = slots[0]?.startsAt;
    const slot2 = slots[slots.length - 1]?.startsAt;

    // Staff cannot use patient request API
    const staffTryReq = await docClient.request("/api/paciente/appointment-requests", {
      method: "POST",
      extraHeaders: { "Idempotency-Key": crypto.randomUUID() },
      body: { serviceCode: svc.code, startsAt: slot1 },
    });
    checks.staffDeniedPatientRequestApi = staffTryReq.status === 403;

    const patLogin = await patClient.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: accounts.patient.email, password: accounts.patient.password },
      retryOn429: true,
    });
    checks.patientLogin = patLogin.status === 200;

    // 1) Patient creates request + idempotent replay
    const idem1 = crypto.randomUUID();
    const req1Res = await patClient.request("/api/paciente/appointment-requests", {
      method: "POST",
      extraHeaders: { "Idempotency-Key": idem1 },
      body: { serviceCode: svc.code, startsAt: slot1 },
    });
    const req1Json = await req1Res.json().catch(() => null);
    checks.requestCreated = req1Res.status === 201 && Boolean(req1Json?.request?.id);

    const replay1Res = await patClient.request("/api/paciente/appointment-requests", {
      method: "POST",
      extraHeaders: { "Idempotency-Key": idem1 },
      body: { serviceCode: svc.code, startsAt: slot1 },
    });
    const replay1Json = await replay1Res.json().catch(() => null);
    checks.requestReplayIdempotent =
      replay1Res.status === 200 && replay1Json?.replayed === true;

    // 2) Second concurrent pending request by same patient is rejected (409)
    const secondPendingRes = await patClient.request("/api/paciente/appointment-requests", {
      method: "POST",
      extraHeaders: { "Idempotency-Key": crypto.randomUUID() },
      body: { serviceCode: svc.code, startsAt: slot2 },
    });
    checks.secondPendingRejected = secondPendingRes.status === 409;

    // 3) Patient withdraws pending request #1
    const withdrawRes = await patClient.request(
      `/api/paciente/appointment-requests/${req1Json.request.id}/withdraw`,
      {
        method: "POST",
        body: { version: req1Json.request.version },
      }
    );
    checks.requestWithdrawn = withdrawRes.status === 200;

    // 4) Patient submits new request #2 on slot2
    const req2Res = await patClient.request("/api/paciente/appointment-requests", {
      method: "POST",
      extraHeaders: { "Idempotency-Key": crypto.randomUUID() },
      body: { serviceCode: svc.code, startsAt: slot2 },
    });
    const req2Json = await req2Res.json().catch(() => null);
    checks.secondRequestCreated = req2Res.status === 201 && Boolean(req2Json?.request?.id);

    // 5) Secretary checks queue and approves request #2 -> creates Appointment atomically
    await secClient.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: accounts.secretary.email, password: accounts.secretary.password },
      retryOn429: true,
    });
    const queueRes = await secClient.request("/api/medico/appointment-requests", {
      method: "GET",
    });
    const queueJson = await queueRes.json().catch(() => null);
    const foundInQueue = (queueJson?.items ?? []).find(
      (i) => i.id === req2Json?.request?.id
    );
    checks.staffQueueContainsRequest = queueRes.status === 200 && Boolean(foundInQueue);

    const approveRes = await secClient.request(
      `/api/medico/appointment-requests/${req2Json.request.id}/approve`,
      {
        method: "POST",
        body: { version: req2Json.request.version },
      }
    );
    const approveJson = await approveRes.json().catch(() => null);
    const createdAppt = approveJson?.appointment;
    checks.staffApprovedCreatesAppointment =
      approveRes.status === 200 && createdAppt?.status === "CONFIRMED";

    // 6) Patient cancels own confirmed appointment
    if (createdAppt?.id) {
      const cancelOwnRes = await patClient.request(
        `/api/paciente/appointments/${createdAppt.id}/cancel`,
        {
          method: "POST",
          body: { version: createdAppt.version },
        }
      );
      checks.patientCancelledOwnAppointment = cancelOwnRes.status === 200;
    }
  } finally {
    if (createdRuleId) {
      const del = await docClient
        .request(`/api/medico/availability/${createdRuleId}`, { method: "DELETE" })
        .catch(() => null);
      checks.ruleCleaned = del?.status === 200;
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

main();
