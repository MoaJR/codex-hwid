/**
 * Conteúdo estruturado do documento clínico emitido para impressão (Fase 6B),
 * em módulo puro (sem banco, sem Next, sem env).
 *
 * Regras:
 * - Quatro tipos com campos fixos (`SIMPLE_PRESCRIPTION`, `MEDICAL_CERTIFICATE`,
 *   `EXAM_REQUEST`, `CLINICAL_REPORT`); campos desconhecidos e texto fora dos
 *   campos permitidos são rejeitados (sem mass assignment de conteúdo clínico).
 * - Canonização em JSON de ordem fixa, o que torna o `contentSha256` determinístico
 *   para verificação de integridade em toda leitura.
 * - Nenhuma afirmação de assinatura ou validade eletrônica: o documento é impresso
 *   e assinado/carimbado fisicamente pelo médico.
 * - Não há campo de CID nesta fatia (o Código de Ética Médica exige autorização
 *   expressa do paciente para exibi-lo; decisão registrada em `docs/DECISIONS.md`).
 */

export const ISSUED_DOCUMENT_TYPES = Object.freeze({
  SIMPLE_PRESCRIPTION: "SIMPLE_PRESCRIPTION",
  MEDICAL_CERTIFICATE: "MEDICAL_CERTIFICATE",
  EXAM_REQUEST: "EXAM_REQUEST",
  CLINICAL_REPORT: "CLINICAL_REPORT",
});

export const ISSUED_DOCUMENT_TYPE_ORDER = Object.freeze([
  "SIMPLE_PRESCRIPTION",
  "MEDICAL_CERTIFICATE",
  "EXAM_REQUEST",
  "CLINICAL_REPORT",
]);

export const ISSUED_DOCUMENT_TYPE_LABELS = Object.freeze({
  SIMPLE_PRESCRIPTION: "Receita simples",
  MEDICAL_CERTIFICATE: "Atestado médico",
  EXAM_REQUEST: "Pedido de exames",
  CLINICAL_REPORT: "Laudo e relatório",
});

export const ISSUED_DOCUMENT_TYPE_DESCRIPTIONS = Object.freeze({
  SIMPLE_PRESCRIPTION:
    "Receituário simples com os itens prescritos e orientações ao paciente.",
  MEDICAL_CERTIFICATE:
    "Atestado de comparecimento ou afastamento, sem exibição de CID nesta versão.",
  EXAM_REQUEST:
    "Solicitação de exames laboratoriais e de imagem, com indicação clínica opcional.",
  CLINICAL_REPORT: "Laudo, relatório clínico e encaminhamento interdisciplinar.",
});

/**
 * Limites e quantidade de itens por tipo. Também alimenta a interface (contadores)
 * para que cliente e servidor compartilhem exatamente os mesmos números.
 */
export const ISSUED_DOCUMENT_TYPE_LIMITS = Object.freeze({
  SIMPLE_PRESCRIPTION: Object.freeze({
    itemsMax: 10,
    medication: 120,
    presentation: 80,
    posology: 200,
    quantity: 40,
    guidance: 1000,
    leaveDaysMax: 0,
    examsMax: 0,
    exam: 0,
    clinicalIndication: 0,
    addressee: 0,
    bodyText: 0,
  }),
  MEDICAL_CERTIFICATE: Object.freeze({
    itemsMax: 0,
    medication: 0,
    presentation: 0,
    posology: 0,
    quantity: 0,
    guidance: 0,
    leaveDaysMax: 365,
    examsMax: 0,
    exam: 0,
    clinicalIndication: 0,
    addressee: 0,
    bodyText: 2000,
  }),
  EXAM_REQUEST: Object.freeze({
    itemsMax: 0,
    medication: 0,
    presentation: 0,
    posology: 0,
    quantity: 0,
    guidance: 0,
    leaveDaysMax: 0,
    examsMax: 20,
    exam: 160,
    clinicalIndication: 1000,
    addressee: 0,
    bodyText: 0,
  }),
  CLINICAL_REPORT: Object.freeze({
    itemsMax: 0,
    medication: 0,
    presentation: 0,
    posology: 0,
    quantity: 0,
    guidance: 0,
    leaveDaysMax: 0,
    examsMax: 0,
    exam: 0,
    clinicalIndication: 0,
    addressee: 200,
    bodyText: 8000,
  }),
});

const PRESCRIPTION_ITEM_FIELDS = Object.freeze([
  "medication",
  "presentation",
  "posology",
  "quantity",
]);

/**
 * @param {unknown} value
 * @returns {boolean}
 */
export function isIssuedDocumentType(value) {
  return typeof value === "string" && ISSUED_DOCUMENT_TYPE_ORDER.includes(value);
}

function normalizeText(value, maxLength) {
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

function assertKnownFields(raw, allowedKeys) {
  for (const key of Object.keys(raw)) {
    if (!allowedKeys.includes(key)) return false;
  }
  return true;
}


function canonicalizePrescription(raw, limits) {
  if (!assertKnownFields(raw, ["items", "guidance"])) {
    return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
  }
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    return { ok: false, code: "CONTENT_EMPTY" };
  }
  if (raw.items.length > limits.itemsMax) {
    return { ok: false, code: "CONTENT_FIELD_INVALID" };
  }

  const items = [];
  for (const entry of raw.items) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      return { ok: false, code: "CONTENT_INVALID" };
    }
    if (!assertKnownFields(entry, PRESCRIPTION_ITEM_FIELDS)) {
      return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
    }
    const normalizedItem = {};
    for (const field of PRESCRIPTION_ITEM_FIELDS) {
      const value = normalizeText(entry[field], limits[field]);
      if (value === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };
      normalizedItem[field] = value;
    }
    if (normalizedItem.medication.length === 0 || normalizedItem.posology.length === 0) {
      return { ok: false, code: "CONTENT_FIELD_INVALID" };
    }
    items.push({
      medication: normalizedItem.medication,
      presentation: normalizedItem.presentation,
      posology: normalizedItem.posology,
      quantity: normalizedItem.quantity,
    });
  }

  const guidance = normalizeText(raw.guidance, limits.guidance);
  if (guidance === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };

  return { ok: true, normalized: { items, guidance } };
}

function canonicalizeCertificate(raw, limits) {
  if (!assertKnownFields(raw, ["bodyText", "leaveDays"])) {
    return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
  }

  const bodyText = normalizeText(raw.bodyText, limits.bodyText);
  if (bodyText === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };
  if (bodyText.length === 0) return { ok: false, code: "CONTENT_EMPTY" };

  let leaveDays = null;
  if (raw.leaveDays !== undefined && raw.leaveDays !== null && raw.leaveDays !== "") {
    const candidate =
      typeof raw.leaveDays === "string" && /^[0-9]{1,3}$/.test(raw.leaveDays.trim())
        ? Number(raw.leaveDays.trim())
        : raw.leaveDays;
    if (
      typeof candidate !== "number" ||
      !Number.isInteger(candidate) ||
      candidate < 1 ||
      candidate > limits.leaveDaysMax
    ) {
      return { ok: false, code: "CONTENT_FIELD_INVALID" };
    }
    leaveDays = candidate;
  }

  return { ok: true, normalized: { bodyText, leaveDays } };
}

function canonicalizeExamRequest(raw, limits) {
  if (!assertKnownFields(raw, ["exams", "clinicalIndication"])) {
    return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
  }
  if (!Array.isArray(raw.exams) || raw.exams.length === 0) {
    return { ok: false, code: "CONTENT_EMPTY" };
  }
  if (raw.exams.length > limits.examsMax) {
    return { ok: false, code: "CONTENT_FIELD_INVALID" };
  }

  const exams = [];
  for (const entry of raw.exams) {
    const value = normalizeText(entry, limits.exam);
    if (value === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };
    if (value.length === 0) return { ok: false, code: "CONTENT_EMPTY" };
    exams.push(value);
  }

  const clinicalIndication = normalizeText(raw.clinicalIndication, limits.clinicalIndication);
  if (clinicalIndication === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };

  return { ok: true, normalized: { exams, clinicalIndication } };
}

function canonicalizeReport(raw, limits) {
  if (!assertKnownFields(raw, ["addressee", "bodyText"])) {
    return { ok: false, code: "CONTENT_UNKNOWN_FIELD" };
  }

  const addressee = normalizeText(raw.addressee, limits.addressee);
  if (addressee === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };

  const bodyText = normalizeText(raw.bodyText, limits.bodyText);
  if (bodyText === null) return { ok: false, code: "CONTENT_FIELD_INVALID" };
  if (bodyText.length === 0) return { ok: false, code: "CONTENT_EMPTY" };

  return { ok: true, normalized: { addressee, bodyText } };
}

/**
 * Canoniza o conteúdo do documento emitido conforme o tipo.
 * @param {unknown} type
 * @param {unknown} raw
 * @returns {({ ok: true, canonical: string, normalized: Record<string, unknown> }
 *   | { ok: false, code: "TYPE_INVALID" | "CONTENT_INVALID" | "CONTENT_UNKNOWN_FIELD" | "CONTENT_FIELD_INVALID" | "CONTENT_EMPTY" })}
 */
export function canonicalizeIssuedDocumentContent(type, raw) {
  if (!isIssuedDocumentType(type)) return { ok: false, code: "TYPE_INVALID" };
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, code: "CONTENT_INVALID" };
  }

  const limits = ISSUED_DOCUMENT_TYPE_LIMITS[type];
  let result;
  switch (type) {
    case ISSUED_DOCUMENT_TYPES.SIMPLE_PRESCRIPTION:
      result = canonicalizePrescription(raw, limits);
      break;
    case ISSUED_DOCUMENT_TYPES.MEDICAL_CERTIFICATE:
      result = canonicalizeCertificate(raw, limits);
      break;
    case ISSUED_DOCUMENT_TYPES.EXAM_REQUEST:
      result = canonicalizeExamRequest(raw, limits);
      break;
    case ISSUED_DOCUMENT_TYPES.CLINICAL_REPORT:
      result = canonicalizeReport(raw, limits);
      break;
    default:
      return { ok: false, code: "TYPE_INVALID" };
  }

  if (!result.ok) return result;
  return {
    ok: true,
    canonical: JSON.stringify(result.normalized),
    normalized: result.normalized,
  };
}

/**
 * Inverso de `canonicalizeIssuedDocumentContent`, para leitura já decifrada.
 * Rejeita canônico adulterado, tipo desconhecido ou campo fora do formato.
 * @param {unknown} type
 * @param {unknown} canonical
 * @returns {Record<string, unknown> | null}
 */
export function parseIssuedDocumentCanonicalContent(type, canonical) {
  if (!isIssuedDocumentType(type)) return null;
  if (typeof canonical !== "string" || canonical.length === 0) return null;

  let parsed;
  try {
    parsed = JSON.parse(canonical);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;

  const result = canonicalizeIssuedDocumentContent(type, parsed);
  if (!result.ok) return null;
  // O canônico precisa ser exatamente a forma determinística esperada.
  if (result.canonical !== canonical) return null;
  return result.normalized;
}

