import "server-only";
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  __douglasVazPrisma?: PrismaClient;
};

export function isDatabaseConfigured(): boolean {
  const url = process.env.DATABASE_URL;
  return typeof url === "string" && url.trim().startsWith("postgresql://") ||
    (typeof url === "string" && url.trim().startsWith("postgres://"));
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
