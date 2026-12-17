/**
 * Conteúdo estruturado do encontro clínico (Fase 6A — PEP), em módulo puro.
 *
 * O prontuário é organizado em quatro blocos fixos. A canonização usa sempre a
 * mesma ordem de campos, o que torna o `contentSha256` determinístico para
 * verificação de integridade após a finalização. Campos desconhecidos são
 * rejeitados para evitar mass assignment de texto clínico fora do prontuário.
 */

export const CLINICAL_ENCOUNTER_FIELD_LIMITS = Object.freeze({
  anamnese: 8000,
  exameEstadoMental: 12000,
  hipotesesDiagnosticas: 4000,
  conduta: 8000,
});

export const CLINICAL_ENCOUNTER_FIELD_ORDER = Object.freeze([
  "anamnese",
  "exameEstadoMental",
  "hipotesesDiagnosticas",
  "conduta",
]);

export const CLINICAL_ADDENDUM_MAX_CHARS = 8000;

function normalizeFieldText(value, maxLength) {
  if (value === undefined || value === null) return "";
  if (typeof value !== "string") return null;
  const cleaned = value
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (cleaned.length > maxLength) return null;
  return cleaned;
}

/**
 * @param {unknown} raw
 * @returns {{ ok: true, canonical: string, normalized: Record<string, string> }
 *   | { ok: false, code: "CONTENT_INVALID" | "CONTENT_UNKNOWN_FIELD" | "CONTENT_FIELD_INVALID" | "CONTENT_EMPTY" }}
 */
export function canonicalizeClinicalEncounterContent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "CONTENT_INVALID" };
  }

  const allowed = new Set(CLINICAL_ENCOUNTER_FIELD_ORDER);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
    }
  }

  const normalized = {};
  for (const field of CLINICAL_ENCOUNTER_FIELD_ORDER) {
    const value = normalizeFieldText(raw[field], CLINICAL_ENCOUNTER_FIELD_LIMITS[field]);
    if (value === null) {
      return { ok: false, code: "CONTENT_FIELD_INVALID" };
    }
    normalized[field] = value;
  }

  const hasContent = CLINICAL_ENCOUNTER_FIELD_ORDER.some((field) => normalized[field].length > 0);
  if (!hasContent) {
    return { ok: false, code: "CONTENT_EMPTY" };
  }

  return { ok: true, canonical: JSON.stringify(normalized), normalized };
}

/**
 * Inverso de `canonicalizeClinicalEncounterContent`, para leitura já decifrada.
 * @param {string} canonical
 * @returns {Record<string, string> | null}
 */
export function parseClinicalEncounterCanonicalContent(canonical) {
  if (typeof canonical !== "string" || canonical.length === 0) return null;
  let parsed;
  try {
    parsed = JSON.parse(canonical);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const result = {};
  for (const field of CLINICAL_ENCOUNTER_FIELD_ORDER) {
    const value = parsed[field];
    result[field] = typeof value === "string" ? value : "";
  }
  return result;
}

/**
 * @param {unknown} raw
 * @returns {string | null}
 */
export function normalizeClinicalAddendumText(raw) {
  const value = normalizeFieldText(raw, CLINICAL_ADDENDUM_MAX_CHARS);
  if (value === null || value.length === 0) return null;
  return value;
}
