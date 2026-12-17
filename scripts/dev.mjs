import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

const DEFAULT_PG_DATA_DIR = path.join(os.homedir(), ".local", "share", "douglas-vaz-pg17");
const DEFAULT_PG_SOCK_DIR = "/tmp/douglas-vaz-pg17-sock";
const SAFE_DB_IDENTIFIER_RE = /^[a-zA-Z0-9_]+$/;

export function parseDevDatabaseTarget(rawUrl) {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.trim().length === 0) {
    return null;
  }

  assertLocalDatabaseUrl(rawUrl);
  const parsed = new URL(rawUrl);
  const host = parsed.hostname;
  const port = Number(parsed.port || "5432");
  const database = parsed.pathname.replace(/^\//, "");

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    const err = new Error("DATABASE_PORT_INVALID");
    err.code = "DATABASE_PORT_INVALID";
    throw err;
  }

  if (!database || !SAFE_DB_IDENTIFIER_RE.test(database)) {
    const err = new Error("DATABASE_NAME_INVALID");
    err.code = "DATABASE_NAME_INVALID";
    throw err;
  }

  return { host, port, database };
}

export function findPendingMigrations(migrationDirs, appliedNames) {
  const appliedSet = new Set(appliedNames);
  return [...migrationDirs].sort().filter((dir) => !appliedSet.has(dir));
}

export function resolveLocalPgPlan({
  port,
  hasUserCluster,
  hasPgCtl,
  hasInitDb,
  hasDocker,
  hasComposeFile,
}) {
  if (hasUserCluster && hasPgCtl) {
    return "start_user_pg_ctl";
  }
  if (port === 5432 && hasDocker && hasComposeFile) {
    return "start_docker_compose";
  }
  if (!hasUserCluster && hasPgCtl && hasInitDb && port !== 5432) {
    return "init_and_start_user_pg_ctl";
  }
  if (hasDocker && hasComposeFile) {
    return "start_docker_compose";
  }
  return "unavailable";
}

function commandExists(cmd) {
  const probe = process.platform === "win32" ? "where" : "which";
  const res = spawnSync(probe, [cmd], { stdio: "ignore" });
  return res.status === 0;
}

function findPgBinary(name) {
  if (commandExists(name)) return name;
  for (const ver of ["17", "16", "18"]) {
    const candidate = `/usr/lib/postgresql/${ver}/bin/${name}`;
    if (fs.existsSync(candidate)) return candidate;
  }
  return null;
}

function isTcpPortOpen(host, port, timeoutMs = 800) {
  const connectHost = host === "localhost" ? "127.0.0.1" : host.replace(/^\[|\]$/g, "");
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (open) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(open);
    };
    socket.setTimeout(timeoutMs);
    socket.once("connect", () => finish(true));
    socket.once("timeout", () => finish(false));
    socket.once("error", () => finish(false));
    socket.connect(port, connectHost);
  });
}

function ensurePrismaClientGenerated(rootDir) {
  const generatedPath = path.join(rootDir, "node_modules", ".prisma", "client");
  if (fs.existsSync(generatedPath)) return;
  console.log("[dev] Gerando Prisma Client local...");
  const npxCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  const res = spawnSync(npxCmd, ["prisma", "generate"], {
    cwd: rootDir,
    stdio: "inherit",
    env: process.env,
  });
  if (res.status !== 0) process.exit(res.status ?? 1);
}

function ensureUserPgSocketDir(sockDir = DEFAULT_PG_SOCK_DIR) {
  if (process.platform === "win32") return;
  fs.mkdirSync(sockDir, { recursive: true, mode: 0o700 });
  fs.chmodSync(sockDir, 0o700);
}

function ensureDatabaseExistsViaPsql({ host, port, database }) {
  const psqlBin = findPgBinary("psql");
  if (!psqlBin) return;
  const baseArgs = ["-w", "-h", host, "-p", String(port), "-U", "postgres", "-d", "postgres"];
  const check = spawnSync(
    psqlBin,
    [...baseArgs, "-tAc", `SELECT 1 FROM pg_database WHERE datname = '${database}'`],
    { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
  );
  if (check.status === 0 && !check.stdout.trim().includes("1")) {
    spawnSync(psqlBin, [...baseArgs, "-c", `CREATE DATABASE ${database};`], { stdio: "ignore" });
  }
}

async function ensureLocalDatabaseReady(rootDir, target) {
  const alreadyOpen = await isTcpPortOpen(target.host, target.port);
  if (!alreadyOpen) {
    const pgDataDir = process.env.LOCAL_PGDATA || DEFAULT_PG_DATA_DIR;
    const pgSockDir = process.env.LOCAL_PGSOCKET_DIR || DEFAULT_PG_SOCK_DIR;
    const pgCtlBin = findPgBinary("pg_ctl");
    const initDbBin = findPgBinary("initdb");
    const hasUserCluster = fs.existsSync(path.join(pgDataDir, "PG_VERSION"));
    const hasDocker = commandExists("docker");
    const hasComposeFile = fs.existsSync(path.join(rootDir, "compose.dev.yml"));

    const plan = resolveLocalPgPlan({
      port: target.port,
      hasUserCluster,
      hasPgCtl: Boolean(pgCtlBin),
      hasInitDb: Boolean(initDbBin),
      hasDocker,
      hasComposeFile,
    });

    if (plan === "init_and_start_user_pg_ctl") {
      console.log(
        `[dev] Inicializando cluster PostgreSQL local em ${pgDataDir} (127.0.0.1:${target.port})...`
      );
      ensureUserPgSocketDir(pgSockDir);
      fs.mkdirSync(pgDataDir, { recursive: true, mode: 0o700 });
      const initRes = spawnSync(
        initDbBin,
        ["-D", pgDataDir, "-U", "postgres", "-A", "trust", "--encoding=UTF8", "--locale=C.UTF-8"],
        { stdio: "ignore" }
      );
      if (initRes.status !== 0) {
        console.error(JSON.stringify({ status: "error", code: "LOCAL_PG_INIT_FAILED" }));
        process.exit(1);
      }
      fs.appendFileSync(
        path.join(pgDataDir, "postgresql.conf"),
        `\nlisten_addresses = '127.0.0.1'\nport = ${target.port}\nunix_socket_directories = '${pgSockDir}'\n`,
        "utf8"
      );
    }

    if (plan === "start_user_pg_ctl" || plan === "init_and_start_user_pg_ctl") {
      console.log(`[dev] Iniciando PostgreSQL local em ${target.host}:${target.port}...`);
      ensureUserPgSocketDir(pgSockDir);
      const logFile = path.join(pgDataDir, "postgres.log");
      const startRes = spawnSync(pgCtlBin, ["-D", pgDataDir, "-l", logFile, "-w", "start"], {
        stdio: "ignore",
      });
      if (startRes.status !== 0) {
        console.error(JSON.stringify({ status: "error", code: "LOCAL_PG_START_FAILED" }));
        process.exit(1);
      }
      ensureDatabaseExistsViaPsql(target);
    } else if (plan === "start_docker_compose") {
      console.log("[dev] Iniciando PostgreSQL local via Docker Compose (compose.dev.yml)...");
      const composeRes = spawnSync(
        "docker",
        ["compose", "-f", "compose.dev.yml", "up", "-d", "--wait"],
        { cwd: rootDir, stdio: "inherit" }
      );
      if (composeRes.status !== 0) {
        console.error(JSON.stringify({ status: "error", code: "DOCKER_COMPOSE_PG_FAILED" }));
        process.exit(1);
      }
    }
  }

  const reachableNow = await isTcpPortOpen(target.host, target.port, 1500);
  if (!reachableNow) {
    if (process.env.AUTH_ENABLED === "true") {
      console.error(
        JSON.stringify({
          status: "error",
          code: "LOCAL_DATABASE_UNREACHABLE",
          dbHost: target.host,
          dbPort: String(target.port),
        })
      );
      process.exit(1);
    }
    console.warn(
      `[dev] Banco local em ${target.host}:${target.port} desligado; iniciando apenas páginas públicas (AUTH_ENABLED=false).`
    );
    return;
  }

  await ensureMigrationsAndBaselineSeeds(rootDir);
}

async function ensureMigrationsAndBaselineSeeds(rootDir) {
  const migrationsRoot = path.join(rootDir, "prisma", "migrations");
  if (!fs.existsSync(migrationsRoot)) return;

  const migrationDirs = fs
    .readdirSync(migrationsRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);
  if (migrationDirs.length === 0) return;

  let pending = migrationDirs;
  try {
    const { PrismaClient } = await import("@prisma/client");
    const prisma = new PrismaClient({ log: [] });
    try {
      const rows = await prisma.$queryRawUnsafe(
        `SELECT migration_name FROM "_prisma_migrations" WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
      );
      const applied = Array.isArray(rows) ? rows.map((r) => r.migration_name) : [];
      pending = findPendingMigrations(migrationDirs, applied);
    } catch {
      pending = migrationDirs;
    } finally {
      await prisma.$disconnect().catch(() => {});
    }
  } catch {
    pending = migrationDirs;
  }

  if (pending.length === 0) return;

  console.log(`[dev] Aplicando ${pending.length} migration(s) pendente(s) no banco local...`);
  for (const scriptRel of [
    "scripts/migrate-deploy.mjs",
    "scripts/seed-articles.mjs",
    "scripts/seed-scheduling.mjs",
  ]) {
    const res = spawnSync(process.execPath, [path.join(rootDir, scriptRel)], {
      cwd: rootDir,
      stdio: "inherit",
      env: process.env,
    });
    if (res.status !== 0) process.exit(res.status ?? 1);
  }
}

export function resolveNextDevArgs(extraArgs = [], env = process.env) {
  const hasExplicitTurbo = extraArgs.some((arg) => arg === "--turbopack" || arg === "--turbo");
  if (hasExplicitTurbo || env?.DEV_BUNDLER === "webpack") {
    return ["dev", ...extraArgs];
  }
  return ["dev", "--turbopack", ...extraArgs];
}

function resolveRequestedDevPort(extraArgs) {
  for (let i = 0; i < extraArgs.length; i += 1) {
    const arg = extraArgs[i];
    if ((arg === "-p" || arg === "--port") && extraArgs[i + 1]) {
      const parsed = Number(extraArgs[i + 1]);
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
    if (arg.startsWith("--port=")) {
      const parsed = Number(arg.slice("--port=".length));
      if (Number.isInteger(parsed) && parsed > 0) return parsed;
    }
  }
  return Number(process.env.PORT || "3000");
}

async function main() {
  const rootDir = process.cwd();
  const extraArgs = process.argv.slice(2);

  try {
    loadLocalEnvFile(rootDir);
    if (process.env.VERCEL_ENV === "production") {
      const err = new Error("VERCEL_PRODUCTION_ENV_FORBIDDEN");
      err.code = "VERCEL_PRODUCTION_ENV_FORBIDDEN";
      throw err;
    }
    const target = parseDevDatabaseTarget(process.env.DATABASE_URL);
    ensurePrismaClientGenerated(rootDir);
    if (target) {
      await ensureLocalDatabaseReady(rootDir, target);
    }
  } catch (err) {
    const safeCode =
      typeof err?.code === "string" && /^[A-Z0-9_]+$/.test(err.code) ? err.code : "DEV_ENV_INVALID";
    console.log(JSON.stringify({ status: "error", code: safeCode }));
    process.exit(1);
  }

  const devPort = resolveRequestedDevPort(extraArgs);
  if (await isTcpPortOpen("127.0.0.1", devPort, 400)) {
    console.warn(
      `[dev] Aviso: a porta ${devPort} já está ocupada em localhost. Se o Next.js mudar de porta, o login exigirá a mesma origem definida em BETTER_AUTH_URL.`
    );
  }

  const nextArgs = resolveNextDevArgs(extraArgs, process.env);
  const nextBin = path.join(rootDir, "node_modules", "next", "dist", "bin", "next");
  const child = fs.existsSync(nextBin)
    ? spawn(process.execPath, [nextBin, ...nextArgs], {
        cwd: rootDir,
        stdio: "inherit",
        env: process.env,
      })
    : spawn(process.platform === "win32" ? "npx.cmd" : "npx", ["next", ...nextArgs], {
        cwd: rootDir,
        stdio: "inherit",
        env: process.env,
      });

  for (const sig of ["SIGINT", "SIGTERM"]) {
    process.on(sig, () => {
      if (!child.killed) child.kill(sig);
    });
  }

  child.on("exit", (code, signal) => {
    if (signal) {
      process.kill(process.pid, signal);
      return;
    }
    process.exit(code ?? 0);
  });
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  main();
}
