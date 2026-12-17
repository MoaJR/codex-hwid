import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { assertLocalDatabaseUrl } from "../scripts/lib/env-loader.mjs";
import { assertLocalBaseUrl } from "../scripts/lib/local-e2e.mjs";
import { parseProvisionArgs } from "../scripts/provision-access.mjs";
import {
  cleanEnvValue,
  evaluateAuthEnvironment,
} from "../src/modules/account/auth-env.mjs";

const ROOT = process.cwd();

function collectFiles(dir, extFilter) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, extFilter));
    } else if (extFilter(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

test("database and E2E guards strictly refuse non-loopback targets without echoing credentials", () => {
  assert.equal(
    assertLocalDatabaseUrl("postgresql://postgres:postgres@127.0.0.1:5432/douglas_vaz_dev"),
    true
  );

  assert.throws(
    () =>
      assertLocalDatabaseUrl(
        "postgresql://prod_user:TopSecret99@db.prisma.io:5432/prod_db"
      ),
    (err) => {
      assert.equal(err.code, "DATABASE_URL_NOT_LOCAL");
      assert.equal(err.message.includes("TopSecret99"), false);
      assert.equal(err.message.includes("db.prisma.io"), false);
      return true;
    }
  );

  assert.equal(assertLocalBaseUrl("http://localhost:3000"), "http://localhost:3000");
  assert.equal(assertLocalBaseUrl("http://127.0.0.1:3100"), "http://127.0.0.1:3100");
  assert.throws(() => assertLocalBaseUrl("https://drdouglasvaz.vercel.app"));
  assert.throws(() => assertLocalBaseUrl("http://user:pass@localhost:3000"));
  assert.throws(() => assertLocalBaseUrl("http://localhost:3000/subpath"));
});

test("provision-access CLI refuses --password arguments and validates --role vs --add-role", () => {
  assert.throws(
    () =>
      parseProvisionArgs([
        "--email",
        "medico@local.test",
        "--name",
        "Dr. Douglas Vaz",
        "--role",
        "DOCTOR",
        "--password",
        "forbidden123456",
        "--confirm",
        "PROVISIONAR",
      ]),
    /PASSWORD_ARG_FORBIDDEN/
  );

  assert.throws(
    () =>
      parseProvisionArgs([
        "--email",
        "medico@local.test",
        "--add-role",
        "ADMIN",
        "--role",
        "DOCTOR",
        "--confirm",
        "PROVISIONAR",
      ]),
    /ADD_ROLE_INCOMPATIBLE_WITH_CREATE_FLAGS/
  );

  const createParsed = parseProvisionArgs([
    "--email",
    "Medico@Local.Test",
    "--name",
    "Dr. Douglas Vaz",
    "--role",
    "doctor",
    "--confirm",
    "PROVISIONAR",
  ]);
  assert.deepEqual(createParsed, {
    mode: "create",
    email: "medico@local.test",
    name: "Dr. Douglas Vaz",
    role: "DOCTOR",
  });

  const addRoleParsed = parseProvisionArgs([
    "--email",
    "Medico@Local.Test",
    "--add-role",
    "admin",
    "--confirm",
    "PROVISIONAR",
  ]);
  assert.deepEqual(addRoleParsed, {
    mode: "add-role",
    email: "medico@local.test",
    role: "ADMIN",
  });
});

test("architectural boundaries: UI components never import Prisma/src/server and zero dangerouslySetInnerHTML exists", () => {
  const srcFiles = collectFiles(path.join(ROOT, "src"), (name) =>
    /\.(ts|tsx|mjs)$/.test(name)
  );
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.equal(
      content.includes("dangerouslySetInnerHTML"),
      false,
      `Forbidden dangerouslySetInnerHTML in ${file}`
    );
  }

  const componentFiles = collectFiles(path.join(ROOT, "src/components"), (name) =>
    /\.(ts|tsx)$/.test(name)
  );
  for (const file of componentFiles) {
    const content = fs.readFileSync(file, "utf8");
    assert.doesNotMatch(content, /@prisma\/client/);
    assert.doesNotMatch(content, /@\/server\//);
  }
});

test("protected pages invoke server-only guards and raw Better Auth endpoints remain disabled", () => {
  const painelLayout = fs.readFileSync(path.join(ROOT, "src/app/painel/layout.tsx"), "utf8");
  const painelPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/(inicio)/page.tsx"),
    "utf8"
  );
  const contaPage = fs.readFileSync(path.join(ROOT, "src/app/painel/conta/page.tsx"), "utf8");
  const authRoute = fs.readFileSync(
    path.join(ROOT, "src/app/api/auth/[...all]/route.ts"),
    "utf8"
  );
  const privacidadePage = fs.readFileSync(
    path.join(ROOT, "src/app/privacidade/page.tsx"),
    "utf8"
  );

  assert.match(painelLayout, /requirePanelPage/);
  assert.match(painelPage, /requirePanelPage/);
  assert.match(contaPage, /requireAccountPage/);

  for (const blocked of [
    "/sign-up/email",
    "/list-sessions",
    "/revoke-other-sessions",
    "/change-password",
  ]) {
    assert.ok(authRoute.includes(blocked), `Expected ${blocked} to be blocked in auth route`);
  }

  // Privacy page invariants: pending titular channel, no removed 2FA claim
  assert.match(privacidadePage, /em confirmação/i);
  assert.doesNotMatch(privacidadePage, /duas etapas|QR Code|autenticador/i);

  // Panel error boundary safety: client-only and zero leaked error/stack strings
  const painelError = fs.readFileSync(path.join(ROOT, "src/app/painel/error.tsx"), "utf8");
  assert.match(painelError, /^"use client";/);
  assert.doesNotMatch(painelError, /@prisma\/client|@\/server\//);
  assert.doesNotMatch(painelError, /error\.message|error\.stack/);
});

test("evaluateAuthEnvironment tolerates quoted/spaced dashboard values, enforces 32-char secret & HTTPS, and never leaks secret strings", () => {
  assert.equal(cleanEnvValue('  "true" \n'), "true");
  assert.equal(cleanEnvValue(" 'https://drdouglasvaz.vercel.app' "), "https://drdouglasvaz.vercel.app");

  const secretValue = "SyntheticTestSecretValueWithAtLeast32Chars!";
  const status = evaluateAuthEnvironment({
    AUTH_ENABLED: ' "TRUE" ',
    DATABASE_URL: ' "postgresql://user:pass@host.internal:5432/db" ',
    BETTER_AUTH_URL: ' "https://drdouglasvaz.vercel.app/" ',
    BETTER_AUTH_SECRET: ` "${secretValue}"\n`,
  });

  assert.equal(status.ready, true);
  assert.equal(status.enabledFlag, true);
  assert.equal(status.databaseConfigured, true);
  assert.equal(status.secretValid, true);
  assert.equal(status.baseUrlValid, true);
  assert.equal(status.canonicalOrigin, "https://drdouglasvaz.vercel.app");
  assert.equal(JSON.stringify(status).includes(secretValue), false);
  assert.equal(JSON.stringify(status).includes("host.internal"), false);

  const disabledStatus = evaluateAuthEnvironment({
    AUTH_ENABLED: "false",
    DATABASE_URL: "prisma+postgres://accelerate.prisma-data.net/?api_key=abc",
    BETTER_AUTH_URL: "https://drdouglasvaz.vercel.app",
    BETTER_AUTH_SECRET: "GERE_UMA_CHAVE_ALEATORIA_COM_PELO_MENOS_32_CARACTERES",
  });
  assert.equal(disabledStatus.enabledFlag, false);
  assert.equal(disabledStatus.databaseConfigured, true);
  assert.equal(disabledStatus.secretValid, false);
  assert.equal(disabledStatus.ready, false);

  const insecureUrlStatus = evaluateAuthEnvironment({
    AUTH_ENABLED: "true",
    DATABASE_URL: "postgresql://user:pass@host.internal:5432/db",
    BETTER_AUTH_URL: "http://drdouglasvaz.vercel.app",
    BETTER_AUTH_SECRET: secretValue,
  });
  assert.equal(insecureUrlStatus.baseUrlValid, false);
  assert.equal(insecureUrlStatus.ready, false);
});

