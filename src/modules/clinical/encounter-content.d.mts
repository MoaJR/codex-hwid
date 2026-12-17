export const CLINICAL_ENCOUNTER_FIELD_LIMITS: Readonly<{
  anamnese: 8000;
  exameEstadoMental: 12000;
  hipotesesDiagnosticas: 4000;
  conduta: 8000;
}>;

export const CLINICAL_ENCOUNTER_FIELD_ORDER: readonly [
  "anamnese",
  "exameEstadoMental",
  "hipotesesDiagnosticas",
  "conduta"
];

export const CLINICAL_ADDENDUM_MAX_CHARS: 8000;

export type ClinicalEncounterContentError =
  | "CONTENT_INVALID"
  | "CONTENT_UNKNOWN_FIELD"
  | "CONTENT_FIELD_INVALID"
  | "CONTENT_EMPTY";

export function canonicalizeClinicalEncounterContent(
  raw: unknown
):
  | { ok: true; canonical: string; normalized: Record<string, string> }
  | { ok: false; code: ClinicalEncounterContentError };

export function parseClinicalEncounterCanonicalContent(
  canonical: string
): Record<string, string> | null;

export function normalizeClinicalAddendumText(raw: unknown): string | null;
