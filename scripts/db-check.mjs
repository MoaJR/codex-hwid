import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

async function main() {
  try {
    if (process.env.VERCEL_ENV !== "production") {
      assertLocalDatabaseUrl();
    }
  } catch (err) {
    console.log(JSON.stringify({ status: "refused", reason: err.code ?? "INVALID_TARGET" }));
    process.exit(1);
  }

  const prisma = new PrismaClient({ log: [] });
  const timer = setTimeout(() => {
    console.log(JSON.stringify({ status: "timeout" }));
    process.exit(1);
  }, 5000);

  try {
    await prisma.$queryRaw`SELECT 1`;
    clearTimeout(timer);
    console.log(JSON.stringify({ status: "ok", selectOne: true }));
  } catch {
    clearTimeout(timer);
    console.log(JSON.stringify({ status: "failed", selectOne: false }));
    process.exit(1);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

main();
