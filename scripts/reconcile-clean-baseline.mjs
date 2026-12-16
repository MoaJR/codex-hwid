import { pathToFileURL } from "node:url";
import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

export const CLEAN_BASELINE_MIGRATION = "20261216000000_init_foundation";

const SAFE_PG_IDENTIFIER_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

function quotePgIdentifier(identifier) {
  if (typeof identifier !== "string" || !SAFE_PG_IDENTIFIER_RE.test(identifier)) {
    const err = new Error("UNSAFE_PG_IDENTIFIER");
    err.code = "UNSAFE_PG_IDENTIFIER";
    throw err;
  }
  return `"${identifier.replace(/"/g, '""')}"`;
}

/**
 * Pure decision helper: determines whether the target database already has the clean
 * December 2026 baseline applied, is completely empty, or holds pre-reset legacy
 * October/November schema artifacts / an interrupted initial baseline attempt.
 */
export function decideBaselineReconciliation({
  migrations = [],
  tables = [],
  enums = [],
}) {
  const cleanBaselineApplied = migrations.some(
    (m) =>
      m.migration_name === CLEAN_BASELINE_MIGRATION &&
      m.finished_at !== null &&
      m.finished_at !== undefined &&
      (m.rolled_back_at === null || m.rolled_back_at === undefined)
  );

  if (cleanBaselineApplied) {
    return { action: "keep_clean_baseline" };
  }

  if (tables.length === 0 && enums.length === 0) {
    return { action: "empty_ready" };
  }

  return {
    action: "reset_legacy_before_baseline",
    tablesToDrop: [...tables],
    enumsToDrop: [...enums],
  };
}

export async function reconcileCleanBaseline() {
  loadLocalEnvFile();

  if (process.env.VERCEL_ENV !== "production") {
    assertLocalDatabaseUrl();
  }

  const prisma = new PrismaClient({ log: [], errorFormat: "minimal" });

  try {
    const tablesRows = await prisma.$queryRaw`
      SELECT c.relname AS table_name
      FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public'
        AND c.relkind = 'r'
        AND NOT EXISTS (
          SELECT 1
          FROM pg_depend d
          WHERE d.classid = 'pg_class'::regclass
            AND d.objid = c.oid
            AND d.deptype = 'e'
        )
      ORDER BY c.relname ASC
    `;

    const enumsRows = await prisma.$queryRaw`
      SELECT t.typname AS enum_name
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
        AND t.typtype = 'e'
        AND NOT EXISTS (
          SELECT 1
          FROM pg_depend d
          WHERE d.classid = 'pg_type'::regclass
            AND d.objid = t.oid
            AND d.deptype = 'e'
        )
      ORDER BY t.typname ASC
    `;

    const tables = tablesRows.map((r) => r.table_name);
    const enums = enumsRows.map((r) => r.enum_name);

    let migrations = [];
    if (tables.includes("_prisma_migrations")) {
      migrations = await prisma.$queryRaw`
        SELECT migration_name, finished_at, rolled_back_at
        FROM "public"."_prisma_migrations"
      `;
    }

    const decision = decideBaselineReconciliation({ migrations, tables, enums });

    if (decision.action === "keep_clean_baseline") {
      return {
        status: "clean_baseline_present",
        legacyReset: false,
        droppedTables: 0,
        droppedEnums: 0,
      };
    }

    if (decision.action === "empty_ready") {
      return {
        status: "empty_database_ready",
        legacyReset: false,
        droppedTables: 0,
        droppedEnums: 0,
      };
    }

    await prisma.$transaction(async (tx) => {
      if (decision.tablesToDrop.length > 0) {
        const tableList = decision.tablesToDrop
          .map((t) => `"public".${quotePgIdentifier(t)}`)
          .join(", ");
        await tx.$executeRawUnsafe(`DROP TABLE IF EXISTS ${tableList} CASCADE`);
      }
      if (decision.enumsToDrop.length > 0) {
        const enumList = decision.enumsToDrop
          .map((e) => `"public".${quotePgIdentifier(e)}`)
          .join(", ");
        await tx.$executeRawUnsafe(`DROP TYPE IF EXISTS ${enumList} CASCADE`);
      }
    });

    return {
      status: "legacy_schema_cleared",
      legacyReset: true,
      droppedTables: decision.tablesToDrop.length,
      droppedEnums: decision.enumsToDrop.length,
    };
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function main() {
  try {
    const summary = await reconcileCleanBaseline();
    console.log(JSON.stringify(summary));
    process.exit(0);
  } catch (err) {
    const safeCode =
      typeof err?.code === "string" && /^[A-Z0-9_]+$/.test(err.code)
        ? err.code
        : "BASELINE_RECONCILE_FAILED";
    console.log(JSON.stringify({ status: "error", code: safeCode }));
    process.exit(1);
  }
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  main();
}
