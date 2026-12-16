import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

const EXPECTED_TABLES = [
  "User",
  "Session",
  "Account",
  "Verification",
  "RateLimit",
  "ApiRateLimit",
  "UserRole",
  "Doctor",
  "Patient",
  "CareAssignment",
  "AuditEvent",
  "Article",
  "ArticleBlock",
];

const EXPECTED_ENUMS = ["Role", "AuditOutcome", "ArticleStatus", "ArticleBlockType"];

const EXPECTED_CHECKS = [
  "Article_slug_format_chk",
  "Article_readingMinutes_positive_chk",
  "Article_version_positive_chk",
  "Article_publishedAt_required_chk",
  "ArticleBlock_position_nonneg_chk",
  "ArticleBlock_text_nonempty_chk",
];

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    assertLocalDatabaseUrl();
  }

  const prisma = new PrismaClient({ log: [] });
  try {
    const tables = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `;
    const tableSet = new Set(tables.map((t) => t.table_name));
    const missingTables = EXPECTED_TABLES.filter((t) => !tableSet.has(t));

    const enums = await prisma.$queryRaw`
      SELECT t.typname
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typtype = 'e'
    `;
    const enumSet = new Set(enums.map((e) => e.typname));
    const missingEnums = EXPECTED_ENUMS.filter((e) => !enumSet.has(e));

    const checks = await prisma.$queryRaw`
      SELECT conname
      FROM pg_constraint
      WHERE contype = 'c'
    `;
    const checkSet = new Set(checks.map((c) => c.conname));
    const missingChecks = EXPECTED_CHECKS.filter((c) => !checkSet.has(c));

    const ok =
      missingTables.length === 0 &&
      missingEnums.length === 0 &&
      missingChecks.length === 0;

    console.log(
      JSON.stringify(
        {
          status: ok ? "ready" : "invalid",
          expectedTables: EXPECTED_TABLES.length,
          presentTables: EXPECTED_TABLES.length - missingTables.length,
          missingTables,
          missingEnums,
          missingChecks,
        },
        null,
        2
      )
    );

    process.exit(ok ? 0 : 1);
  } catch {
    console.log(JSON.stringify({ status: "error" }));
    process.exit(1);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

main();
