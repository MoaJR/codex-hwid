import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { resolveNextDevArgs } from "../scripts/dev.mjs";
import {
  classifyDevWatchAction,
  hasUseClientHeader,
  mergeDevReloadActions,
  shouldIgnoreDevWatchPath,
} from "../src/modules/dev/live-reload-policy.mjs";

const ROOT = process.cwd();

test("resolveNextDevArgs enables Turbopack by default and supports webpack fallback", () => {
  assert.deepEqual(resolveNextDevArgs([], {}), ["dev", "--turbopack"]);
  assert.deepEqual(resolveNextDevArgs(["-p", "3050"], {}), [
    "dev",
    "--turbopack",
    "-p",
    "3050",
  ]);
  assert.deepEqual(resolveNextDevArgs(["--turbopack"], {}), ["dev", "--turbopack"]);
  assert.deepEqual(resolveNextDevArgs(["--turbo"], {}), ["dev", "--turbo"]);
  assert.deepEqual(resolveNextDevArgs(["-p", "3000"], { DEV_BUNDLER: "webpack" }), [
    "dev",
    "-p",
    "3000",
  ]);
});

test("live-reload-policy ignores .env*, build outputs, swap files, and docs while classifying code saves", () => {
  for (const ignored of [
    "",
    ".env",
    ".env.local",
    ".env.local.accounts",
    "src/.env.test",
    ".next/server/app/page.js",
    "node_modules/next/index.js",
    ".git/index",
    "test-results/run.json",
    "playwright-report/index.html",
    "docs/PROGRESS.md",
    "tests/dev-live-reload.test.mjs",
    "src/app/page.tsx.swp",
    "src/app/page.tsx~",
    "src/app/page.tsx.tmp.1234",
    "tsconfig.tsbuildinfo",
  ]) {
    assert.equal(shouldIgnoreDevWatchPath(ignored), true, `Expected ${ignored} to be ignored`);
    assert.equal(classifyDevWatchAction(ignored), null);
  }

  assert.equal(hasUseClientHeader('"use client";\nimport React from "react";'), true);
  assert.equal(
    hasUseClientHeader("// header comment\n/* block */\n'use client';\nexport function X() {}"),
    true
  );
  assert.equal(hasUseClientHeader('import Image from "next/image";'), false);

  // Full reload targets (APIs, server modules, domain .mjs, public assets, Prisma, Next config)
  assert.equal(classifyDevWatchAction("next.config.mjs"), "reload");
  assert.equal(classifyDevWatchAction("prisma/schema.prisma"), "reload");
  assert.equal(classifyDevWatchAction("public/brand/icone-logo.png"), "reload");
  assert.equal(classifyDevWatchAction("src/app/api/articles/route.ts"), "reload");
  assert.equal(classifyDevWatchAction("src/server/auth/config.ts"), "reload");
  assert.equal(classifyDevWatchAction("src/modules/scheduling/outcomes.mjs"), "reload");

  // RSC refresh targets (Server Components and static content/config)
  assert.equal(
    classifyDevWatchAction("src/app/page.tsx", { hasUseClientDirective: false }),
    "refresh"
  );
  assert.equal(classifyDevWatchAction("src/config/doctor.ts"), "refresh");
  assert.equal(classifyDevWatchAction("src/content/treatments.ts"), "refresh");

  // HMR targets (Client Components and CSS)
  assert.equal(
    classifyDevWatchAction("src/app/painel/error.tsx", { hasUseClientDirective: true }),
    "hmr"
  );
  assert.equal(classifyDevWatchAction("src/components/site/site-shell.tsx"), "hmr");
  assert.equal(classifyDevWatchAction("src/app/globals.css"), "hmr");
  assert.equal(classifyDevWatchAction("src/styles/tokens.css"), "hmr");

  // Action priority escalation
  assert.equal(mergeDevReloadActions(null, "hmr"), "hmr");
  assert.equal(mergeDevReloadActions("hmr", "refresh"), "refresh");
  assert.equal(mergeDevReloadActions("refresh", "hmr"), "refresh");
  assert.equal(mergeDevReloadActions("refresh", "reload"), "reload");
  assert.equal(mergeDevReloadActions("reload", "hmr"), "reload");
});

test("dev reload endpoint and client component remain strictly disabled in production and leak zero paths", () => {
  const routeSource = fs.readFileSync(
    path.join(ROOT, "src/app/api/dev/reload/route.ts"),
    "utf8"
  );
  const layoutSource = fs.readFileSync(path.join(ROOT, "src/app/layout.tsx"), "utf8");
  const nextConfigSource = fs.readFileSync(path.join(ROOT, "next.config.mjs"), "utf8");

  assert.match(
    routeSource,
    /process\.env\.NODE_ENV\s*!==\s*"development"\s*\|\|\s*process\.env\.VERCEL_ENV\s*===\s*"production"/
  );
  assert.match(routeSource, /status:\s*404/);
  assert.match(layoutSource, /process\.env\.NODE_ENV\s*===\s*"development"\s*\?\s*<DevAutoReload\s*\/>/);
  assert.match(nextConfigSource, /allowedDevOrigins:\s*\[[^\]]*"127\.0\.0\.1"/);
  assert.match(nextConfigSource, /serverComponentsHmrCache:\s*false/);
});
