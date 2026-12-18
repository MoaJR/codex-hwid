import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import {
  computeOldestAgeDays,
  evaluatePrivacyConsistency,
} from "../scripts/check-privacy.mjs";
import {
  parseRetentionArgs,
  RETENTION_CONFIRM_TOKEN,
  RETENTION_POLICY,
} from "../scripts/apply-retention.mjs";
import { validateLocalBootstrapEnv } from "../scripts/lib/bootstrap-env-check.mjs";
import {
  CLEAN_BASELINE_MIGRATION,
  decideBaselineReconciliation,
} from "../scripts/reconcile-clean-baseline.mjs";
import {
  findPendingMigrations,
  parseDevDatabaseTarget,
  resolveLocalPgPlan,
} from "../scripts/dev.mjs";

const ROOT = process.cwd();

test("privacy:check helpers compute integer age in days and enforce aggregate consistency without PII", () => {
  const nowMs = Date.parse("2026-12-16T18:00:00.000Z");
  assert.equal(computeOldestAgeDays(null, nowMs), null);
  assert.equal(computeOldestAgeDays("2026-12-16T10:00:00.000Z", nowMs), 0);
  assert.equal(computeOldestAgeDays("2026-12-06T18:00:00.000Z", nowMs), 10);

  const healthy = evaluatePrivacyConsistency({
    doctorsCount: 1,
    doctorRolesWithoutProfile: 0,
    patientRolesWithoutProfile: 0,
    appointmentsWithoutEvents: 0,
    approvedRequestsWithoutAppointment: 0,
    auditEventsWithEmailMarker: 0,
  });
  assert.equal(Object.values(healthy).every(Boolean), true);

  const broken = evaluatePrivacyConsistency({
    doctorsCount: 2,
    doctorRolesWithoutProfile: 1,
    patientRolesWithoutProfile: 0,
    appointmentsWithoutEvents: 0,
    approvedRequestsWithoutAppointment: 1,
    auditEventsWithEmailMarker: 1,
  });
  assert.equal(broken.singleOrZeroDoctor, false);
  assert.equal(broken.everyDoctorRoleHasProfile, false);
  assert.equal(broken.approvedRequestsLinkedToAppointment, false);
  assert.equal(broken.auditFreeOfEmailMarkers, false);
});

test("retention:apply defaults to read-only dry-run, requires --confirm RETENCAO, and keeps D3/D7 historical categories protected", () => {
  assert.deepEqual(parseRetentionArgs([]), { mode: "dry-run", apply: false });
  assert.deepEqual(parseRetentionArgs(["--dry-run"]), { mode: "dry-run", apply: false });
  assert.deepEqual(parseRetentionArgs(["--confirm", RETENTION_CONFIRM_TOKEN]), {
    mode: "apply",
    apply: true,
  });

  assert.throws(
    () => parseRetentionArgs(["--confirm", "WRONG"]),
    (err) => err.code === "CONFIRMATION_REQUIRED"
  );
  assert.throws(
    () => parseRetentionArgs(["--dry-run", "--confirm", RETENTION_CONFIRM_TOKEN]),
    (err) => err.code === "CONFLICTING_RETENTION_FLAGS"
  );
  assert.throws(
    () => parseRetentionArgs(["--force"]),
    (err) => err.code === "UNKNOWN_RETENTION_FLAG"
  );

  assert.equal(RETENTION_POLICY.auditEvents.retentionYears, 5);
  assert.equal(RETENTION_POLICY.auditEvents.automaticPurge, false);
  assert.equal(RETENTION_POLICY.appointments.retentionYears, 20);
  assert.equal(RETENTION_POLICY.appointments.automaticPurge, false);
  assert.equal(RETENTION_POLICY.editorial.automaticPurge, false);
  assert.equal(RETENTION_POLICY.appointmentRequests.decisionId, "D7");
  assert.equal(RETENTION_POLICY.appointmentRequests.status, "approved");
  assert.equal(RETENTION_POLICY.appointmentRequests.retentionYears, 5);
  assert.equal(RETENTION_POLICY.appointmentRequests.automaticPurge, false);
});

test("local:bootstrap env validator enforces loopback URLs, blocks production and weak secrets, and never echoes credentials", () => {
  const validEnv = {
    DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:5432/douglas_vaz_dev?schema=public",
    AUTH_ENABLED: "true",
    BETTER_AUTH_URL: "http://localhost:3000",
    BETTER_AUTH_SECRET: "local-dev-only-synthetic-key-with-more-than-32-chars",
  };
  const summary = validateLocalBootstrapEnv(validEnv);
  assert.deepEqual(summary, {
    status: "env_valid",
    dbHost: "127.0.0.1",
    dbPort: "5432",
    database: "douglas_vaz_dev",
    authEnabled: true,
    baseOrigin: "http://localhost:3000",
  });

  assert.throws(
    () =>
      validateLocalBootstrapEnv({
        ...validEnv,
        VERCEL_ENV: "production",
      }),
    (err) => err.code === "VERCEL_PRODUCTION_ENV_FORBIDDEN"
  );

  assert.throws(
    () =>
      validateLocalBootstrapEnv({
        ...validEnv,
        DATABASE_URL: "postgresql://prod:SuperSecret77@remote-host.internal:5432/prod",
      }),
    (err) =>
      err.code === "DATABASE_URL_NOT_LOCAL" &&
      !err.message.includes("SuperSecret77") &&
      !err.message.includes("remote-host.internal")
  );

  assert.throws(
    () =>
      validateLocalBootstrapEnv({
        ...validEnv,
        BETTER_AUTH_URL: "https://drdouglasvaz.vercel.app",
      }),
    (err) => err.code === "BETTER_AUTH_URL_NOT_LOCAL"
  );

  assert.throws(
    () =>
      validateLocalBootstrapEnv({
        ...validEnv,
        BETTER_AUTH_SECRET: "COLE_AQUI_A_CHAVE_LOCAL_GERADA",
      }),
    (err) => err.code === "BETTER_AUTH_SECRET_WEAK_OR_PLACEHOLDER"
  );

  const bootstrapScript = fs.readFileSync(
    path.join(ROOT, "scripts/local-bootstrap.sh"),
    "utf8"
  );
  assert.match(bootstrapScript, /bootstrap-env-check\.mjs/);
  assert.doesNotMatch(bootstrapScript, /cp\s+\.env\.example\s+\.env\.local/);
});

test("privacy:check and retention:apply CLI invocations refuse external databases without leaking secrets and stay out of production build", () => {
  const remoteDb = "postgresql://admin_user:SensitiveToken8844@prod-db.example.org:5432/clinic";

  for (const scriptRel of [
    "scripts/check-privacy.mjs",
    "scripts/apply-retention.mjs",
    "scripts/migrate-deploy.mjs",
    "scripts/reconcile-clean-baseline.mjs",
    "scripts/dev.mjs",
  ]) {
    const res = spawnSync(process.execPath, [path.join(ROOT, scriptRel)], {
      cwd: ROOT,
      env: {
        PATH: process.env.PATH,
        DATABASE_URL: remoteDb,
      },
      encoding: "utf8",
    });

    assert.equal(res.status, 1, `Expected ${scriptRel} to fail on non-local DB`);
    const combined = `${res.stdout}\n${res.stderr}`;
    assert.equal(combined.includes("SensitiveToken8844"), false);
    assert.equal(combined.includes("prod-db.example.org"), false);
    const payload = JSON.parse(res.stdout.trim());
    assert.equal(payload.status, "error");
    assert.equal(payload.code, "DATABASE_URL_NOT_LOCAL");
  }

  const buildScript = fs.readFileSync(path.join(ROOT, "scripts/build.mjs"), "utf8");
  assert.equal(buildScript.includes("check-privacy"), false);
  assert.equal(buildScript.includes("apply-retention"), false);
  assert.equal(buildScript.includes("reconcile-clean-baseline"), true);

  // Baseline reconciliation never drops objects once CLEAN_BASELINE_MIGRATION has finished
  assert.deepEqual(
    decideBaselineReconciliation({
      migrations: [
        {
          migration_name: CLEAN_BASELINE_MIGRATION,
          finished_at: new Date(),
          rolled_back_at: null,
        },
      ],
      tables: ["_prisma_migrations", "User", "Appointment"],
      enums: ["Role"],
    }),
    { action: "keep_clean_baseline" }
  );

  // Interrupted/failed CLEAN_BASELINE_MIGRATION alongside legacy tables triggers one-time clean reset
  assert.deepEqual(
    decideBaselineReconciliation({
      migrations: [
        {
          migration_name: "20261023204500_initial_platform",
          finished_at: new Date(),
          rolled_back_at: null,
        },
        {
          migration_name: CLEAN_BASELINE_MIGRATION,
          finished_at: null,
          rolled_back_at: null,
        },
      ],
      tables: ["_prisma_migrations", "User", "TwoFactor", "MoodEntry"],
      enums: ["Role", "AppointmentMode"],
    }),
    {
      action: "reset_legacy_before_baseline",
      tablesToDrop: ["_prisma_migrations", "User", "TwoFactor", "MoodEntry"],
      enumsToDrop: ["Role", "AppointmentMode"],
    }
  );

  const privacyDoc = fs.readFileSync(path.join(ROOT, "docs/PRIVACY.md"), "utf8");
  const readmeDoc = fs.readFileSync(path.join(ROOT, "README.md"), "utf8");
  assert.match(privacyDoc, /\|\s*D1\s*\|/);
  assert.match(privacyDoc, /\|\s*D6\s*\|/);
  assert.match(privacyDoc, /\|\s*D7\s*\|[^\n]*aprovada em 17\/12\/2026/);
  assert.match(privacyDoc, /\|\s*D8\s*\|[^\n]*aprovada em 17\/12\/2026/);
  assert.doesNotMatch(
    privacyDoc,
    /D7[^\n]*sem aprovação|pendente de aprovação/i,
    "D7 foi aprovada em 17/12/2026 e não pode voltar a constar como pendente"
  );
  assert.doesNotMatch(privacyDoc, /postgresql:\/\/[^\s]+:[^\s]+@/i);
  assert.match(readmeDoc, /docs\/PRIVACY\.md/);
});

test("dev.mjs helpers validate loopback database target, detect pending migrations, and select local PG strategy", () => {
  assert.equal(parseDevDatabaseTarget(""), null);
  assert.deepEqual(
    parseDevDatabaseTarget("postgresql://postgres@127.0.0.1:5433/douglas_vaz_dev?schema=public"),
    { host: "127.0.0.1", port: 5433, database: "douglas_vaz_dev" }
  );
  assert.throws(
    () => parseDevDatabaseTarget("postgresql://user:Secret99@remote.db.internal:5432/clinic"),
    (err) => err.code === "DATABASE_URL_NOT_LOCAL" && !err.message.includes("Secret99")
  );
  assert.throws(
    () => parseDevDatabaseTarget("postgresql://postgres@127.0.0.1:5432/bad-name;drop"),
    (err) => err.code === "DATABASE_NAME_INVALID"
  );

  assert.deepEqual(
    findPendingMigrations(["002_second", "001_first"], ["001_first"]),
    ["002_second"]
  );
  assert.deepEqual(findPendingMigrations(["001_first"], ["001_first"]), []);

  assert.equal(
    resolveLocalPgPlan({
      port: 5433,
      hasUserCluster: true,
      hasPgCtl: true,
      hasInitDb: true,
      hasDocker: false,
      hasComposeFile: true,
    }),
    "start_user_pg_ctl"
  );
  assert.equal(
    resolveLocalPgPlan({
      port: 5432,
      hasUserCluster: false,
      hasPgCtl: false,
      hasInitDb: false,
      hasDocker: true,
      hasComposeFile: true,
    }),
    "start_docker_compose"
  );
  assert.equal(
    resolveLocalPgPlan({
      port: 5433,
      hasUserCluster: false,
      hasPgCtl: true,
      hasInitDb: true,
      hasDocker: false,
      hasComposeFile: true,
    }),
    "init_and_start_user_pg_ctl"
  );
});
