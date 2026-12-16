import { NextResponse } from "next/server";
import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/server/auth/config";

/**
 * Raw provider endpoints disabled by security policy (docs/SECURITY.md & docs/ROUTES.md):
 * - Public sign-up is forbidden; provisioning occurs exclusively via trusted CLI.
 * - Session listing/revocation and password change must pass through /api/account/*
 *   wrappers to enforce projection allowlists, shared rate limits, and transactional audit.
 */
const DISABLED_RAW_AUTH_SUFFIXES = new Set([
  "/sign-up/email",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/change-password",
]);

function isDisabledAuthEndpoint(url: string): boolean {
  const { pathname } = new URL(url);
  const suffix = pathname.replace(/^\/api\/auth/, "").replace(/\/+$/, "");
  return DISABLED_RAW_AUTH_SUFFIXES.has(suffix);
}

async function handleAuthRequest(request: Request) {
  if (isDisabledAuthEndpoint(request.url)) {
    return NextResponse.json(
      { error: "NOT_FOUND", message: "Recurso indisponível." },
      { status: 404 }
    );
  }

  const auth = getAuth();
  if (!auth) {
    return NextResponse.json(
      {
        error: "AUTH_DISABLED",
        message: "Autenticação indisponível neste ambiente.",
      },
      { status: 503 }
    );
  }

  const handler = toNextJsHandler(auth);
  if (request.method === "GET") {
    return handler.GET(request);
  }
  if (request.method === "POST") {
    return handler.POST(request);
  }

  return NextResponse.json(
    { error: "METHOD_NOT_ALLOWED", message: "Método não suportado." },
    { status: 405 }
  );
}

export async function GET(request: Request) {
  return handleAuthRequest(request);
}

export async function POST(request: Request) {
  return handleAuthRequest(request);
}
