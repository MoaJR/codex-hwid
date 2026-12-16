import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getPrisma, isDatabaseConfigured } from "@/server/db/client";

const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);

export interface AuthEnvValidation {
  enabledFlag: boolean;
  databaseConfigured: boolean;
  secretValid: boolean;
  baseUrlValid: boolean;
  canonicalOrigin: string | null;
  ready: boolean;
}

export function isLoopbackHostname(hostname: string): boolean {
  return LOOPBACK_HOSTS.has(hostname.toLowerCase());
}

export function getAuthEnvironmentStatus(): AuthEnvValidation {
  const enabledFlag = process.env.AUTH_ENABLED === "true";
  const databaseConfigured = isDatabaseConfigured();

  const rawSecret = process.env.BETTER_AUTH_SECRET ?? "";
  const secretValid =
    rawSecret.length >= 32 &&
    !rawSecret.includes("GERE_UMA_CHAVE") &&
    !rawSecret.includes("COLE_AQUI");

  let baseUrlValid = false;
  let canonicalOrigin: string | null = null;
  const rawBaseUrl = process.env.BETTER_AUTH_URL ?? "";

  if (rawBaseUrl) {
    try {
      const parsed = new URL(rawBaseUrl);
      const isHttps = parsed.protocol === "https:";
      const isLocalHttp =
        parsed.protocol === "http:" && isLoopbackHostname(parsed.hostname);

      if ((isHttps || isLocalHttp) && parsed.pathname === "/" && !parsed.username && !parsed.password) {
        baseUrlValid = true;
        canonicalOrigin = parsed.origin;
      } else if (
        (isHttps || isLocalHttp) &&
        (parsed.pathname === "" || parsed.pathname === "/") &&
        !parsed.username &&
        !parsed.password
      ) {
        baseUrlValid = true;
        canonicalOrigin = parsed.origin;
      }
    } catch {
      baseUrlValid = false;
    }
  }

  return {
    enabledFlag,
    databaseConfigured,
    secretValid,
    baseUrlValid,
    canonicalOrigin,
    ready: enabledFlag && databaseConfigured && secretValid && baseUrlValid,
  };
}

function createAuthInstance(canonicalOrigin: string) {
  const prisma = getPrisma();
  const isSecureOrigin = canonicalOrigin.startsWith("https://");

  return betterAuth({
    baseURL: canonicalOrigin,
    secret: process.env.BETTER_AUTH_SECRET!,
    trustedOrigins: [canonicalOrigin],
    database: prismaAdapter(prisma, {
      provider: "postgresql",
    }),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      maxPasswordLength: 128,
      autoSignIn: true,
    },
    session: {
      expiresIn: 60 * 60 * 12, // 12h
      updateAge: 60 * 30,      // 30m
      cookieCache: {
        enabled: false,
      },
    },
    rateLimit: {
      enabled: true,
      storage: "database",
      window: 60,
      max: 60,
      customRules: {
        "/sign-in/email": {
          window: 60,
          max: 5,
        },
      },
    },
    advanced: {
      useSecureCookies: isSecureOrigin,
      defaultCookieAttributes: {
        httpOnly: true,
        sameSite: "lax",
        secure: isSecureOrigin,
      },
    },
  });
}

let cachedAuthInstance: ReturnType<typeof createAuthInstance> | null = null;

export function getAuth() {
  const status = getAuthEnvironmentStatus();
  if (!status.ready || !status.canonicalOrigin) {
    return null;
  }

  if (!cachedAuthInstance) {
    cachedAuthInstance = createAuthInstance(status.canonicalOrigin);
  }

  return cachedAuthInstance;
}
