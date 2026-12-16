import { execFileSync } from "node:child_process";

function run(cmd, args) {
  execFileSync(cmd, args, { stdio: "inherit" });
}

run("npx", ["prisma", "generate"]);

if (process.env.VERCEL_ENV === "production") {
  run("npx", ["prisma", "migrate", "deploy"]);
  run("node", ["scripts/inspect-schema.mjs"]);
  run("node", ["scripts/seed-articles.mjs"]);
  run("node", ["scripts/seed-scheduling.mjs"]);
  run("node", ["scripts/check-scheduling.mjs"]);
}

run("npx", ["next", "build"]);
