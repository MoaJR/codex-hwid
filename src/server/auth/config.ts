import "server-only";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { getPrisma } from "@/server/db/client";
import {
  evaluateAuthEnvironment,
  getNormalizedAuthSecret,
  isLoopbackHostname,
  type AuthEnvValidation,
} from "@/modules/account/auth-env.mjs";

export { isLoopbackHostname };
export type { AuthEnvValidation };

export function getAuthEnvironmentStatus(): AuthEnvValidation {
  return evaluateAuthEnvironment(process.env);
}

function createAuthInstance(canonicalOrigin: string, secret: string) {
  const prisma = getPrisma();
  const isSecureOrigin = canonicalOrigin.startsWith("https://");

  return betterAuth({
    baseURL: canonicalOrigin,
    secret,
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
    cachedAuthInstance = createAuthInstance(
      status.canonicalOrigin,
      getNormalizedAuthSecret(process.env)
    );
  }

  return cachedAuthInstance;
}
