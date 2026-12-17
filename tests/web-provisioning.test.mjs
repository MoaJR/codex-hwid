import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { verifySetupSecretConstantTime } from "../src/modules/account/setup-secret.mjs";

const ROOT = process.cwd();

test("verifySetupSecretConstantTime matches valid 16+ char secrets and rejects short, empty, or mismatched values", () => {
  const secret = "synthetic-owner-setup-secret-key-2026";
  assert.equal(verifySetupSecretConstantTime(secret, secret), true);
  assert.equal(verifySetupSecretConstantTime(`  ${secret}  `, secret), true);
  assert.equal(verifySetupSecretConstantTime("wrong-secret-value-here", secret), false);
  assert.equal(verifySetupSecretConstantTime("", secret), false);
  // Weak / short expected secrets (<16 chars, e.g. 123456) are always rejected
  assert.equal(verifySetupSecretConstantTime("123456", "123456"), false);
  assert.equal(verifySetupSecretConstantTime("short-secret-15", "short-secret-15"), false);
  assert.equal(verifySetupSecretConstantTime(secret, null), false);
});

test("web provisioning APIs enforce 12-char password floor, canonical origin, RBAC separation, and zero default passwords", () => {
  const ownerRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/setup/owner/route.ts"),
    "utf8"
  );
  const staffRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/admin/staff/route.ts"),
    "utf8"
  );
  const patientRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/medico/patients/route.ts"),
    "utf8"
  );
  const provisioningStore = fs.readFileSync(
    path.join(ROOT, "src/modules/account/provisioning.ts"),
    "utf8"
  );

  for (const [label, source] of [
    ["owner setup route", ownerRoute],
    ["admin staff route", staffRoute],
    ["medico patients route", patientRoute],
  ]) {
    assert.match(source, /validateCanonicalOrigin/, `Expected origin check in ${label}`);
    assert.match(source, /consumeApiRateLimit/, `Expected rate limit in ${label}`);
    assert.match(source, /\.min\(12/, `Expected 12-char password floor in ${label}`);
    assert.match(source, /\.strict\(\)/, `Expected strict Zod schema in ${label}`);
    assert.doesNotMatch(source, /123456/, `Forbidden weak password literal in ${label}`);
  }

  // RBAC separation: /api/admin/staff requires SETTINGS_MANAGE and never touches Patient/Appointment
  assert.match(staffRoute, /PERMISSIONS\.SETTINGS_MANAGE/);
  assert.doesNotMatch(staffRoute, /patient|appointment/i);

  // /api/medico/patients requires APPOINTMENT_WRITE (DOCTOR or SECRETARY, never isolated ADMIN)
  assert.match(patientRoute, /PERMISSIONS\.APPOINTMENT_WRITE/);

  // One-time owner bootstrap locks permanently via advisory lock + zero user/doctor invariant
  assert.match(provisioningStore, /pg_advisory_xact_lock/);
  assert.match(provisioningStore, /SETUP_ALREADY_COMPLETED/);
  assert.match(provisioningStore, /hashPassword/);
});

test("provisioning forms and mobile drawers use defined notice styles, accessible error bindings, and keyboard focus traps", () => {
  const initialSetupForm = fs.readFileSync(
    path.join(ROOT, "src/components/auth/initial-setup-form.tsx"),
    "utf8"
  );
  const secretaryPanel = fs.readFileSync(
    path.join(ROOT, "src/components/admin/secretary-access-panel.tsx"),
    "utf8"
  );
  const staffAgendaWorkspace = fs.readFileSync(
    path.join(ROOT, "src/components/scheduling/staff-agenda-workspace.tsx"),
    "utf8"
  );
  const siteShell = fs.readFileSync(
    path.join(ROOT, "src/components/site/site-shell.tsx"),
    "utf8"
  );
  const appShell = fs.readFileSync(
    path.join(ROOT, "src/components/dashboard/app-shell.tsx"),
    "utf8"
  );

  assert.doesNotMatch(initialSetupForm, /alert-banner/);
  assert.doesNotMatch(secretaryPanel, /alert-banner/);
  assert.match(initialSetupForm, /context-notice-danger/);
  assert.match(initialSetupForm, /context-notice-success/);
  assert.match(initialSetupForm, /aria-describedby/);

  assert.match(secretaryPanel, /context-notice/);
  assert.match(secretaryPanel, /aria-controls="form-cadastro-secretaria"/);
  assert.match(secretaryPanel, /aria-describedby/);

  assert.match(staffAgendaWorkspace, /id="staff-agenda-feedback"/);
  assert.match(staffAgendaWorkspace, /aria-controls="form-cadastro-paciente"/);
  assert.match(staffAgendaWorkspace, /aria-describedby/);
  assert.match(staffAgendaWorkspace, /inputMode="email"/);

  for (const [label, source] of [
    ["site shell", siteShell],
    ["app shell", appShell],
  ]) {
    assert.match(source, /inert/, `Expected inert background header in ${label}`);
    assert.match(source, /Tab/, `Expected Tab focus trap handling in ${label}`);
  }
});

