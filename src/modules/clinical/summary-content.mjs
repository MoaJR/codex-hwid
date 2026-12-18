/**
 * Resumo clínico longitudinal do paciente (Fase 6A — PEP), em módulo puro.
 *
 * O resumo antecede o prontuário: reúne alergias medicamentosas, comorbidades clínicas,
 * medicações contínuas em uso e alertas clínicos discretos. São quatro campos fixos, sem
 * texto livre fora deles: a canonização usa sempre a mesma ordem e campos desconhecidos
 * são rejeitados para evitar mass assignment de conteúdo clínico fora do resumo.
 *
 * “Contatos de apoio autorizados pelo paciente” ficaram deliberadamente fora desta
 * entrega: é dado pessoal de terceiro e exige fluxo de consentimento no portal do
 * paciente, que ainda não existe (registrado em `docs/DECISIONS.md`).
 */

export const CLINICAL_SUMMARY_FIELD_LIMITS = Object.freeze({
  alergias: 2000,
  comorbidades: 4000,
  medicacoesContinuas: 4000,
  alertasClinicos: 1000,
});

export const CLINICAL_SUMMARY_FIELD_ORDER = Object.freeze([
  "alergias",
  "comorbidades",
  "medicacoesContinuas",
  "alertasClinicos",
]);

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
export function canonicalizeClinicalSummaryContent(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "CONTENT_INVALID" };
  }

  const allowed = new Set(CLINICAL_SUMMARY_FIELD_ORDER);
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
    }
  }

  const normalized = {};
  for (const field of CLINICAL_SUMMARY_FIELD_ORDER) {
    const value = normalizeFieldText(raw[field], CLINICAL_SUMMARY_FIELD_LIMITS[field]);
    if (value === null) {
      return { ok: false, code: "CONTENT_FIELD_INVALID" };
    }
    normalized[field] = value;
  }

  const hasContent = CLINICAL_SUMMARY_FIELD_ORDER.some((field) => normalized[field].length > 0);
  if (!hasContent) {
    return { ok: false, code: "CONTENT_EMPTY" };
  }

  return { ok: true, canonical: JSON.stringify(normalized), normalized };
}

/**
 * Inverso de `canonicalizeClinicalSummaryContent`, para leitura já decifrada.
 * @param {string} canonical
 * @returns {Record<string, string> | null}
 */
export function parseClinicalSummaryCanonicalContent(canonical) {
  if (typeof canonical !== "string" || canonical.length === 0) return null;
  let parsed;
  try {
    parsed = JSON.parse(canonical);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const result = {};
  for (const field of CLINICAL_SUMMARY_FIELD_ORDER) {
    const value = parsed[field];
    result[field] = typeof value === "string" ? value : "";
  }
  return result;
}
