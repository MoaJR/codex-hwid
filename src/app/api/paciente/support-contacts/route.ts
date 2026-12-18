import { NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import {
  SUPPORT_CONTACT_CONSENT_VERSION,
  SUPPORT_CONTACT_FIELD_LIMITS,
} from "@/modules/clinical/support-contact-content.mjs";
import {
  createOwnSupportContact,
  listOwnSupportContacts,
} from "@/modules/clinical/support-contacts-store";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;
const MAX_CONTACT_BODY_BYTES = 4 * 1024;

/** Campos fixos do contato de apoio: campos desconhecidos são rejeitados. */
const CreateContactSchema = z
  .object({
    content: z
      .object({
        name: z.string().max(SUPPORT_CONTACT_FIELD_LIMITS.name),
        relationship: z.string().max(SUPPORT_CONTACT_FIELD_LIMITS.relationship).optional(),
        phone: z.string().max(SUPPORT_CONTACT_FIELD_LIMITS.phone),
      })
      .strict(),
    consentAccepted: z.literal(true),
    consentVersion: z.string().min(1).max(8),
  })
  .strict();

function createContactErrorResponse(code: string): NextResponse {
  switch (code) {
    case "FORBIDDEN":
      return NextResponse.json(
        { error: "FORBIDDEN", message: "Apenas o próprio paciente pode registrar contatos de apoio." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    case "CONSENT_REQUIRED":
      return NextResponse.json(
        { error: "CONSENT_REQUIRED", message: "É necessário aceitar o texto de consentimento." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    case "MAX_ACTIVE":
      return NextResponse.json(
        { error: "MAX_ACTIVE", message: "Limite de contatos de apoio ativos atingido. Revogue um contato para adicionar outro." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    case "CONTENT_INVALID":
    case "CONTENT_UNKNOWN_FIELD":
    case "CONTENT_FIELD_INVALID":
    case "CONTENT_EMPTY":
      return NextResponse.json(
        { error: "VALIDATION_ERROR", message: "Confira nome, relação e telefone do contato de apoio." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    case "ENCRYPTION_UNAVAILABLE":
      return NextResponse.json(
        { error: "ENCRYPTION_UNAVAILABLE", message: "Registro de contatos indisponível neste momento." },
        { status: 503, headers: NO_STORE_HEADERS }
      );
    default:
      return NextResponse.json(
        { error: "INTEGRITY_MISMATCH", message: "Não foi possível confirmar a integridade dos contatos registrados." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
  }
}

/** Lista os contatos de apoio do próprio paciente (ativos e revogados). */
export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const res = await listOwnSupportContacts(actor);
    if (!res.ok) return createContactErrorResponse(res.code);
    return NextResponse.json(
      { items: res.data, consentVersion: SUPPORT_CONTACT_CONSENT_VERSION },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível listar os contatos de apoio." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

/** Registra um contato de apoio do próprio paciente com consentimento explícito. */
export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  const bodyCheck = await readBoundedJson(request, MAX_CONTACT_BODY_BYTES);
  if (!bodyCheck.ok) return bodyCheck.response;

  const parsed = CreateContactSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: "Dados inválidos para registrar o contato de apoio." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (parsed.data.consentVersion !== SUPPORT_CONTACT_CONSENT_VERSION) {
    return NextResponse.json(
      { error: "CONSENT_VERSION_MISMATCH", message: "O texto de consentimento foi atualizado. Recarregue a página e leia novamente." },
      { status: 409, headers: NO_STORE_HEADERS }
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
        { status: 429, headers: { ...NO_STORE_HEADERS, "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    const res = await createOwnSupportContact(actor, {
      content: parsed.data.content,
      consentAccepted: parsed.data.consentAccepted,
    });
    if (!res.ok) return createContactErrorResponse(res.code);

    return NextResponse.json({ ok: true, contact: res.data }, { status: 201, headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível registrar o contato de apoio." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
