import "server-only";
import { PrismaClient } from "@prisma/client";
import { isDatabaseUrlConfigured } from "@/modules/account/auth-env.mjs";

const globalForPrisma = globalThis as unknown as {
  __douglasVazPrisma?: PrismaClient;
};

export function isDatabaseConfigured(): boolean {
  return isDatabaseUrlConfigured(process.env.DATABASE_URL);
}

/**
 * Lazy PrismaClient initialization so Next.js static builds never connect
 * when DATABASE_URL is absent.
 */
export function getPrisma(): PrismaClient {
  if (!isDatabaseConfigured()) {
    throw new Error("DATABASE_NOT_CONFIGURED");
  }

  if (!globalForPrisma.__douglasVazPrisma) {
    globalForPrisma.__douglasVazPrisma = new PrismaClient({
      log: ["error"],
    });
  }

  return globalForPrisma.__douglasVazPrisma;
}
