/**
 * Contato de apoio autorizado pelo paciente (Fase 6A — pendência com consentimento).
 *
 * Módulo puro (sem banco, sem Next, sem env): recebe apenas dados já normalizados e
 * devolve o JSON canônico que o domínio cifra no envelope AES-256-GCM.
 *
 * Regras:
 * - Três campos fixos — `name`, `relationship`, `phone` — em ordem fixa; qualquer
 *   campo desconhecido é rejeitado (evita mass assignment).
 * - `name` e `phone` são obrigatórios; `relationship` é opcional.
 * - O telefone aceita apenas `+`, dígitos, parênteses, hífen, ponto e espaço, com
 *   8 a 20 dígitos — é dado pessoal de terceiro, então nada de texto livre.
 * - O texto do consentimento vive aqui (versão `SUPPORT_CONTACT_CONSENT_VERSION`);
 *   quem registra precisa aceitá-lo, e o servidor guarda a versão vigente.
 */

export const SUPPORT_CONTACT_CONSENT_VERSION = "1";

export const SUPPORT_CONTACT_CONSENT_TEXT =
  "Autorizo o registro deste contato de apoio no meu prontuário, para uso do Dr. Douglas Vaz em situações de cuidado e segurança durante o meu acompanhamento. Declaro que informei este contato por iniciativa própria e que posso revogar esta autorização a qualquer momento neste portal.";

export const SUPPORT_CONTACT_MAX_ACTIVE = 5;

export const SUPPORT_CONTACT_FIELD_ORDER = Object.freeze(["name", "relationship", "phone"]);

export const SUPPORT_CONTACT_FIELD_LIMITS = Object.freeze({
  name: 120,
  relationship: 60,
  phone: 24,
});

const PHONE_ALLOWED = /^[0-9+().\s-]+$/;
const PHONE_MIN_DIGITS = 8;
const PHONE_MAX_DIGITS = 20;

function normalizeText(value, maxLength) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length > maxLength) return null;
  return cleaned;
}

/**
 * @param {unknown} raw
 * @returns {{ ok: true, canonical: string, normalized: { name: string, relationship: string, phone: string } }
 *   | { ok: false, code: "CONTENT_INVALID" | "CONTENT_UNKNOWN_FIELD" | "CONTENT_FIELD_INVALID" | "CONTENT_EMPTY" }}
 */
export function canonicalizeSupportContactContent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "CONTENT_INVALID" };
  }

  const allowed = new Set(SUPPORT_CONTACT_FIELD_ORDER);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
  }

  const name = normalizeText(raw.name, SUPPORT_CONTACT_FIELD_LIMITS.name);
  const relationship = normalizeText(raw.relationship, SUPPORT_CONTACT_FIELD_LIMITS.relationship);
  const phone = normalizeText(raw.phone, SUPPORT_CONTACT_FIELD_LIMITS.phone);
  if (name === null || relationship === null || phone === null) {
    return { ok: false, code: "CONTENT_FIELD_INVALID" };
  }
  if (name.length === 0 || phone.length === 0) {
    return { ok: false, code: "CONTENT_EMPTY" };
  }
  if (name.length < 2) return { ok: false, code: "CONTENT_FIELD_INVALID" };
  if (!PHONE_ALLOWED.test(phone)) return { ok: false, code: "CONTENT_FIELD_INVALID" };
  const digits = phone.replace(/\D/g, "");
  if (digits.length < PHONE_MIN_DIGITS || digits.length > PHONE_MAX_DIGITS) {
    return { ok: false, code: "CONTENT_FIELD_INVALID" };
  }

  const normalized = { name, relationship, phone };
  return { ok: true, canonical: JSON.stringify(normalized), normalized };
}

/**
 * Inverso de `canonicalizeSupportContactContent`, para leitura já decifrada.
 * @param {string} canonical
 * @returns {{ name: string, relationship: string, phone: string } | null}
 */
export function parseSupportContactCanonicalContent(canonical) {
  if (typeof canonical !== "string" || canonical.length === 0) return null;
  let parsed;
  try {
    parsed = JSON.parse(canonical);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const result = {};
  for (const field of SUPPORT_CONTACT_FIELD_ORDER) {
    const value = parsed[field];
    if (typeof value !== "string") return null;
    result[field] = value;
  }
  // `relationship` é opcional (string vazia é válida); nome e telefone não.
  if (result.name.length === 0 || result.phone.length === 0) return null;
  return result;
}
