import path from "node:path";
import { execFileSync } from "node:child_process";

const ROOT = process.cwd();
const PRISMA_CLI = path.join(ROOT, "node_modules", "prisma", "build", "index.js");
const NEXT_CLI = path.join(ROOT, "node_modules", "next", "dist", "bin", "next");

function runNode(label, scriptArgs) {
  console.log(`[build] ${label}`);
  execFileSync(process.execPath, scriptArgs, {
    stdio: "inherit",
    env: process.env,
  });
}

runNode("prisma generate", [PRISMA_CLI, "generate"]);

if (process.env.VERCEL_ENV === "production") {
  runNode("auth-check (report-only)", ["scripts/auth-check.mjs", "--report-only"]);
  runNode("reconcile-clean-baseline", ["scripts/reconcile-clean-baseline.mjs"]);
  runNode("prisma migrate deploy", [PRISMA_CLI, "migrate", "deploy"]);
  runNode("inspect-schema", ["scripts/inspect-schema.mjs"]);
  runNode("seed-articles", ["scripts/seed-articles.mjs"]);
  runNode("seed-scheduling", ["scripts/seed-scheduling.mjs"]);
  runNode("check-scheduling", ["scripts/check-scheduling.mjs"]);
}

runNode("next build", [NEXT_CLI, "build"]);
