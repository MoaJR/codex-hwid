import "server-only";
import { NextResponse } from "next/server";
import type { PrismaClient } from "@prisma/client";
import { getAuthEnvironmentStatus } from "@/server/auth/config";

/**
 * Enforces exact canonical Origin matching on sensitive mutations (CSRF defense).
 */
export function validateCanonicalOrigin(request: Request): { ok: true } | { ok: false; response: NextResponse } {
  const env = getAuthEnvironmentStatus();
  const originHeader = request.headers.get("origin");

  if (!env.canonicalOrigin || !originHeader || originHeader !== env.canonicalOrigin) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "ORIGIN_FORBIDDEN", message: "Origem da requisição não autorizada." },
        { status: 403 }
      ),
    };
  }

  return { ok: true };
}

/**
 * Reads and parses a strict JSON body enforcing Content-Type and byte size limit.
 */
export async function readBoundedJson(
  request: Request,
  maxBytes = 1024
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("application/json")) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "UNSUPPORTED_MEDIA_TYPE", message: "Formato de requisição inválido." },
        { status: 415 }
      ),
    };
  }

  const declaredLength = request.headers.get("content-length");
  if (declaredLength && Number(declaredLength) > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PAYLOAD_TOO_LARGE", message: "Corpo da requisição excede o limite permitido." },
        { status: 413 }
      ),
    };
  }

  let rawText: string;
  try {
    rawText = await request.text();
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "INVALID_BODY", message: "Não foi possível ler a requisição." },
        { status: 400 }
      ),
    };
  }

  if (Buffer.byteLength(rawText, "utf8") > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "PAYLOAD_TOO_LARGE", message: "Corpo da requisição excede o limite permitido." },
        { status: 413 }
      ),
    };
  }

  if (rawText.trim().length === 0) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "INVALID_JSON", message: "Corpo JSON obrigatório." },
        { status: 400 }
      ),
    };
  }

  try {
    return { ok: true, data: JSON.parse(rawText) };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "INVALID_JSON", message: "Corpo JSON malformado." },
        { status: 400 }
      ),
    };
  }
}

/**
 * Database-backed rate limiter per scope + actor using ApiRateLimit table.
 */
export async function consumeApiRateLimit(
  prisma: PrismaClient,
  scope: string,
  subjectKey: string,
  limit: number,
  windowMs: number
): Promise<{ allowed: boolean; retryAfterSeconds: number }> {
  const now = Date.now();
  const bucket = Math.floor(now / windowMs);
  const key = `${scope}:${subjectKey}:${bucket}`;
  const resetAt = new Date((bucket + 1) * windowMs);

  const record = await prisma.apiRateLimit.upsert({
    where: { key },
    create: {
      key,
      count: 1,
      resetAt,
    },
    update: {
      count: { increment: 1 },
    },
    select: {
      count: true,
      resetAt: true,
    },
  });

  if (record.count > limit) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt.getTime() - now) / 1000));
    return { allowed: false, retryAfterSeconds };
  }

  return { allowed: true, retryAfterSeconds: 0 };
}
