import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { loadLocalEnvFile } from "./lib/env-loader.mjs";
import {
  assertLocalBaseUrl,
  createCookieClient,
  loadFictitiousAccounts,
} from "./lib/local-e2e.mjs";

loadLocalEnvFile();

const COOLDOWN_MS = 16 * 60 * 1000;
const LOCK_FILE = ".e2e-account.lock";

export function parseE2eAccountArgs(argv) {
  let confirm = null;
  let baseUrl = process.env.E2E_BASE_URL || process.env.BETTER_AUTH_URL || "http://localhost:3000";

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

  const origin = assertLocalBaseUrl(baseUrl);
  return { origin };
}

export function checkCooldownLock(cwd = process.cwd(), nowMs = Date.now()) {
  const lockPath = path.join(cwd, LOCK_FILE);
  if (!fs.existsSync(lockPath)) {
    return { allowed: true, lockPath };
  }
  const lastRun = Number(fs.readFileSync(lockPath, "utf8").trim());
  if (!Number.isNaN(lastRun) && nowMs - lastRun < COOLDOWN_MS) {
    return { allowed: false, lockPath };
  }
  return { allowed: true, lockPath };
}

export function generateTemporaryPassword() {
  return `Temp_${crypto.randomBytes(24).toString("base64url")}!9aA`;
}

async function main() {
  let parsed;
  try {
    parsed = parseE2eAccountArgs(process.argv.slice(2));
  } catch (err) {
    console.log(JSON.stringify({ status: "refused", reason: err.message }));
    process.exit(1);
  }

  const cooldown = checkCooldownLock();
  if (!cooldown.allowed) {
    console.log(JSON.stringify({ status: "refused", reason: "E2E_ACCOUNT_COOLDOWN" }));
    process.exit(1);
  }

  const accounts = loadFictitiousAccounts();
  const targetAccount = accounts?.accountTest ?? accounts?.patient;
  if (!targetAccount) {
    console.log(JSON.stringify({ status: "refused", reason: "FICTITIOUS_ACCOUNTS_MISSING" }));
    process.exit(1);
  }

  const checks = {
    twoLogins: false,
    unauthenticatedRevokeRejected: false,
    originRequired: false,
    rawSessionEndpointDisabled: false,
    rawPasswordEndpointDisabled: false,
    revokeOthersSucceeded: false,
    revokedSessionDenied: false,
    currentSessionPreserved: false,
    wrongCurrentPasswordRejected: false,
    passwordChanged: false,
    oldPasswordRejected: false,
    newPasswordAccepted: false,
    passwordRestored: false,
    originalPasswordAccepted: false,
  };

  const anon = createCookieClient(parsed.origin);
  const sessionA = createCookieClient(parsed.origin);
  const sessionB = createCookieClient(parsed.origin);

  const unauthRevoke = await anon.request("/api/account/sessions/revoke-others", {
    method: "POST",
    body: {},
  });
  checks.unauthenticatedRevokeRejected = unauthRevoke.status === 401;

  const rawSession = await anon.request("/api/auth/list-sessions", { method: "GET" });
  checks.rawSessionEndpointDisabled = rawSession.status === 404;

  const rawPwd = await anon.request("/api/auth/change-password", {
    method: "POST",
    body: {},
  });
  checks.rawPasswordEndpointDisabled = rawPwd.status === 404;

  const loginA = await sessionA.request("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: targetAccount.email, password: targetAccount.password },
    retryOn429: true,
  });
  const loginB = await sessionB.request("/api/auth/sign-in/email", {
    method: "POST",
    body: { email: targetAccount.email, password: targetAccount.password },
    retryOn429: true,
  });
  checks.twoLogins = loginA.status === 200 && loginB.status === 200;

  const missingOrigin = await sessionA.request("/api/account/sessions/revoke-others", {
    method: "POST",
    body: {},
    includeOrigin: false,
  });
  checks.originRequired = missingOrigin.status === 403;

  const revokeRes = await sessionA.request("/api/account/sessions/revoke-others", {
    method: "POST",
    body: {},
  });
  const revokeBody = await revokeRes.json().catch(() => ({}));
  checks.revokeOthersSucceeded =
    revokeRes.status === 200 && revokeBody.ok === true && revokeBody.revokedCount >= 1;

  const checkRevokedB = await sessionB.request("/painel/conta", { method: "GET" });
  checks.revokedSessionDenied = checkRevokedB.status === 307 || checkRevokedB.status === 302;

  const checkPreservedA = await sessionA.request("/painel/conta", { method: "GET" });
  checks.currentSessionPreserved = checkPreservedA.status === 200;

  // Record cooldown lock before mutating password
  fs.writeFileSync(cooldown.lockPath, String(Date.now()), { mode: 0o600 });

  const tempPassword = generateTemporaryPassword();

  const wrongCurrent = await sessionA.request("/api/account/password", {
    method: "POST",
    body: {
      currentPassword: "WrongCurrentPassword_12345!",
      newPassword: tempPassword,
      confirmPassword: tempPassword,
    },
  });
  checks.wrongCurrentPasswordRejected = wrongCurrent.status === 400;

  const changeRes = await sessionA.request("/api/account/password", {
    method: "POST",
    body: {
      currentPassword: targetAccount.password,
      newPassword: tempPassword,
      confirmPassword: tempPassword,
    },
  });
  checks.passwordChanged = changeRes.status === 200;

  if (checks.passwordChanged) {
    try {
      const clientOld = createCookieClient(parsed.origin);
      const oldLogin = await clientOld.request("/api/auth/sign-in/email", {
        method: "POST",
        body: { email: targetAccount.email, password: targetAccount.password },
        retryOn429: true,
      });
      checks.oldPasswordRejected = oldLogin.status >= 400 && oldLogin.status < 500 && oldLogin.status !== 429;

      const clientNew = createCookieClient(parsed.origin);
      const newLogin = await clientNew.request("/api/auth/sign-in/email", {
        method: "POST",
        body: { email: targetAccount.email, password: tempPassword },
        retryOn429: true,
      });
      checks.newPasswordAccepted = newLogin.status === 200;
    } finally {
      // Always restore original password from sessionA
      const restoreRes = await sessionA.request("/api/account/password", {
        method: "POST",
        body: {
          currentPassword: tempPassword,
          newPassword: targetAccount.password,
          confirmPassword: targetAccount.password,
        },
      });
      checks.passwordRestored = restoreRes.status === 200;
    }

    const clientRestored = createCookieClient(parsed.origin);
    const restoredLogin = await clientRestored.request("/api/auth/sign-in/email", {
      method: "POST",
      body: { email: targetAccount.email, password: targetAccount.password },
      retryOn429: true,
    });
    checks.originalPasswordAccepted = restoredLogin.status === 200;
  }

  const failedChecks = Object.entries(checks)
    .filter(([, passed]) => !passed)
    .map(([name]) => name);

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
