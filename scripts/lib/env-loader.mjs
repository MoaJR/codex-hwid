import fs from "node:fs";
import path from "node:path";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

/**
 * Loads .env.local into process.env if present without overwriting existing env vars
 * and without ever printing or returning secret values.
 */
export function loadLocalEnvFile(cwd = process.cwd()) {
  const envPath = path.join(cwd, ".env.local");
  if (!fs.existsSync(envPath)) return false;

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }

    if (process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
  return true;
}

/**
 * Validates that DATABASE_URL is present and points strictly to a loopback host.
 * Never echoes URL, host, or credentials in error codes.
 */
export function assertLocalDatabaseUrl(rawUrl = process.env.DATABASE_URL) {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    const err = new Error("DATABASE_URL_MISSING");
    err.code = "DATABASE_URL_MISSING";
    throw err;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    const err = new Error("DATABASE_URL_INVALID");
    err.code = "DATABASE_URL_INVALID";
    throw err;
  }

  if (!LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())) {
    const err = new Error("DATABASE_URL_NOT_LOCAL");
    err.code = "DATABASE_URL_NOT_LOCAL";
    throw err;
  }

  return true;
}
