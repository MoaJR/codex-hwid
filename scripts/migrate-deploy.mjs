import { spawnSync } from "node:child_process";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

function main() {
  try {
    loadLocalEnvFile();

    if (process.env.VERCEL_ENV !== "production") {
      assertLocalDatabaseUrl();
    }
  } catch (err) {
    const safeCode =
      typeof err?.code === "string" && /^[A-Z0-9_]+$/.test(err.code)
        ? err.code
        : "MIGRATE_ENV_INVALID";
    console.log(JSON.stringify({ status: "error", code: safeCode }));
    process.exit(1);
  }

  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  const result = spawnSync(npxCmd, ["prisma", "migrate", "deploy"], {
    stdio: "inherit",
    env: process.env,
  });

  process.exit(result.status ?? 1);
}

main();
