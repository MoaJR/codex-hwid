import { loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

const enabled = process.env.AUTH_ENABLED === "true";
const dbConfigured =
  typeof process.env.DATABASE_URL === "string" &&
  /^postgres(ql)?:\/\//.test(process.env.DATABASE_URL.trim());

const secret = process.env.BETTER_AUTH_SECRET ?? "";
const secretLengthOk =
  secret.length >= 32 &&
  !secret.includes("GERE_UMA_CHAVE") &&
  !secret.includes("COLE_AQUI");

let baseUrlValid = false;
let baseUrlLoopback = false;
try {
  const parsed = new URL(process.env.BETTER_AUTH_URL ?? "");
  const isLoop = ["localhost", "127.0.0.1", "::1", "[::1]"].includes(
    parsed.hostname.toLowerCase()
  );
  baseUrlLoopback = isLoop;
  baseUrlValid =
    (parsed.protocol === "https:" || (parsed.protocol === "http:" && isLoop)) &&
    !parsed.username &&
    !parsed.password;
} catch {
  baseUrlValid = false;
}

const ready = enabled && dbConfigured && secretLengthOk && baseUrlValid;

console.log(
  JSON.stringify(
    {
      status: ready ? "ready" : "incomplete",
      authEnabled: enabled,
      databaseConfigured: dbConfigured,
      secretLengthOk,
      baseUrlValid,
      baseUrlLoopback,
    },
    null,
    2
  )
);

process.exit(ready ? 0 : 1);
