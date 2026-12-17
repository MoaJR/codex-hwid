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

test("provisioning and setup UI components, navigation drawers, and /painel/error.tsx meet feedback, focus-trap, and safety invariants", () => {
  const secPanel = fs.readFileSync(
    path.join(ROOT, "src/components/admin/secretary-access-panel.tsx"),
    "utf8"
  );
  const setupForm = fs.readFileSync(
    path.join(ROOT, "src/components/auth/initial-setup-form.tsx"),
    "utf8"
  );
  const appShell = fs.readFileSync(
    path.join(ROOT, "src/components/dashboard/app-shell.tsx"),
    "utf8"
  );
  const siteShell = fs.readFileSync(
    path.join(ROOT, "src/components/site/site-shell.tsx"),
    "utf8"
  );
  const painelError = fs.readFileSync(
    path.join(ROOT, "src/app/painel/error.tsx"),
    "utf8"
  );

  for (const [label, source] of [
    ["SecretaryAccessPanel", secPanel],
    ["InitialSetupForm", setupForm],
  ]) {
    assert.doesNotMatch(source, /alert-banner/, `Obsolete alert-banner class in ${label}`);
    assert.match(source, /context-notice context-notice-danger/, `Missing styled error notice in ${label}`);
    assert.match(source, /aria-invalid=/, `Missing aria-invalid binding in ${label}`);
    assert.match(source, /aria-describedby=/, `Missing aria-describedby binding in ${label}`);
    assert.match(source, /inputMode="email"/, `Missing email inputMode in ${label}`);
  }

  for (const [label, src] of [
    ["app-shell", appShell],
    ["site-shell", siteShell],
  ]) {
    assert.match(src, /inert:\s*true/, `Expected modal inert background in ${label}`);
    assert.match(src, /event\.key\s*===\s*"Tab"/, `Expected Tab focus trap in ${label}`);
    assert.match(src, /matchMedia/, `Expected desktop resize auto-close in ${label}`);
  }

  assert.match(painelError, /^"use client";/);
  assert.match(painelError, /Tentar novamente/);
  assert.match(painelError, /href="\/painel"/);
  assert.doesNotMatch(painelError, /@prisma\/client|@\/server\//);
  assert.doesNotMatch(painelError, /error\.message|error\.stack/);
});
