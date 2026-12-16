import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./env-loader.mjs";
import { assertLocalBaseUrl } from "./local-e2e.mjs";

const PLACEHOLDER_SECRETS = new Set([
  "COLE_AQUI_A_CHAVE_LOCAL_GERADA",
  "substitua-por-chave-local-aleatoria-com-48-bytes-em-base64url",
  "changeme",
]);

/**
 * Validates local bootstrap environment contract without creating or modifying `.env.local`
 * and without printing credentials or secret values.
 */
export function validateLocalBootstrapEnv(env = process.env, { requireEnvFile = false, cwd = process.cwd() } = {}) {
  if (requireEnvFile) {
    const envLocalPath = path.join(cwd, ".env.local");
    if (!fs.existsSync(envLocalPath)) {
      const err = new Error("ENV_LOCAL_MISSING");
      err.code = "ENV_LOCAL_MISSING";
      throw err;
    }
  }

  if (env.VERCEL_ENV === "production") {
    const err = new Error("VERCEL_PRODUCTION_ENV_FORBIDDEN");
    err.code = "VERCEL_PRODUCTION_ENV_FORBIDDEN";
    throw err;
  }

  assertLocalDatabaseUrl(env.DATABASE_URL);
  const parsedDb = new URL(env.DATABASE_URL);
  const databaseName = parsedDb.pathname.replace(/^\//, "");
  if (!databaseName) {
    const err = new Error("DATABASE_NAME_MISSING");
    err.code = "DATABASE_NAME_MISSING";
    throw err;
  }

  let baseOrigin = null;
  if (env.BETTER_AUTH_URL) {
    try {
      baseOrigin = assertLocalBaseUrl(env.BETTER_AUTH_URL);
    } catch {
      const err = new Error("BETTER_AUTH_URL_NOT_LOCAL");
      err.code = "BETTER_AUTH_URL_NOT_LOCAL";
      throw err;
    }
  }

  const authEnabled = env.AUTH_ENABLED === "true";
  if (authEnabled) {
    if (!baseOrigin) {
      const err = new Error("BETTER_AUTH_URL_MISSING");
      err.code = "BETTER_AUTH_URL_MISSING";
      throw err;
    }
    const secret = typeof env.BETTER_AUTH_SECRET === "string" ? env.BETTER_AUTH_SECRET.trim() : "";
    if (secret.length < 32 || PLACEHOLDER_SECRETS.has(secret)) {
      const err = new Error("BETTER_AUTH_SECRET_WEAK_OR_PLACEHOLDER");
      err.code = "BETTER_AUTH_SECRET_WEAK_OR_PLACEHOLDER";
      throw err;
    }
  }

  return {
    status: "env_valid",
    dbHost: parsedDb.hostname,
    dbPort: parsedDb.port || "5432",
    database: databaseName,
    authEnabled,
    baseOrigin,
  };
}

function main() {
  try {
    loadLocalEnvFile();
    const summary = validateLocalBootstrapEnv(process.env, { requireEnvFile: true });
    console.log(JSON.stringify(summary));
    process.exit(0);
  } catch (err) {
    const safeCode =
      typeof err?.code === "string" && /^[A-Z0-9_]+$/.test(err.code)
        ? err.code
        : "BOOTSTRAP_ENV_INVALID";
    console.log(JSON.stringify({ status: "error", code: safeCode }));
    process.exit(1);
  }
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  main();
}
