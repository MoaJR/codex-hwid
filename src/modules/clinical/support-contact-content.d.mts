export const SUPPORT_CONTACT_CONSENT_VERSION: "1";
export const SUPPORT_CONTACT_CONSENT_TEXT: string;
export const SUPPORT_CONTACT_MAX_ACTIVE: 5;

export const SUPPORT_CONTACT_FIELD_ORDER: readonly ["name", "relationship", "phone"];

export const SUPPORT_CONTACT_FIELD_LIMITS: Readonly<{
  name: 120;
  relationship: 60;
  phone: 24;
}>;

export type SupportContactContentError =
  | "CONTENT_INVALID"
  | "CONTENT_UNKNOWN_FIELD"
  | "CONTENT_FIELD_INVALID"
  | "CONTENT_EMPTY";

export interface SupportContactContent {
  name: string;
  relationship: string;
  phone: string;
}

export function canonicalizeSupportContactContent(
  raw: unknown
):
  | { ok: true; canonical: string; normalized: SupportContactContent }
  | { ok: false; code: SupportContactContentError };

export function parseSupportContactCanonicalContent(
  canonical: string
): SupportContactContent | null;
