import { NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { revokeOwnSupportContact } from "@/modules/clinical/support-contacts-store";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const MAX_BODY_BYTES = 1024;

const ContactIdSchema = z.string().uuid();
const RevokeSchema = z.object({ version: z.number().int().min(1) }).strict();

/**
 * Revoga o consentimento de um contato de apoio do próprio paciente.
 * A revogação é aditiva (não exclui o registro) e remove o contato da visão clínica.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const { id } = await context.params;
  const rawId = (id ?? "").trim();
  if (!ContactIdSchema.safeParse(rawId).success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Contato de apoio inválido." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const bodyCheck = await readBoundedJson(request, MAX_BODY_BYTES);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = RevokeSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Informe a versão do contato para revogar." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "patient:support-contacts-write",
      actor.userId,
      10,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas alterações em sequência. Aguarde um minuto." },
        {
          status: 429,
          headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const res = await revokeOwnSupportContact(actor, {
      contactId: rawId,
      version: parsed.data.version,
    });
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Apenas o próprio paciente pode revogar este contato." },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Contato de apoio não encontrado." },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      return NextResponse.json(
        { error: "VERSION_CONFLICT", message: "O contato foi alterado em outra sessão. Recarregue a página." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json({ ok: true, contact: res.data }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível revogar o contato de apoio." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
