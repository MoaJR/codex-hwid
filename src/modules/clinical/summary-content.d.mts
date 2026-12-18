export const CLINICAL_SUMMARY_FIELD_LIMITS: Readonly<{
  alergias: 2000;
  comorbidades: 4000;
  medicacoesContinuas: 4000;
  alertasClinicos: 1000;
}>;

export const CLINICAL_SUMMARY_FIELD_ORDER: readonly [
  "alergias",
  "comorbidades",
  "medicacoesContinuas",
  "alertasClinicos"
];

export type ClinicalSummaryContentError =
  | "CONTENT_INVALID"
  | "CONTENT_UNKNOWN_FIELD"
  | "CONTENT_FIELD_INVALID"
  | "CONTENT_EMPTY";

export function canonicalizeClinicalSummaryContent(
  raw: unknown
):
  | { ok: true; canonical: string; normalized: Record<string, string> }
  | { ok: false; code: ClinicalSummaryContentError };

export function parseClinicalSummaryCanonicalContent(
  canonical: string
): Record<string, string> | null;
