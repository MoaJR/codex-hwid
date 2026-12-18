export const ISSUED_DOCUMENT_TYPES: Readonly<{
  SIMPLE_PRESCRIPTION: "SIMPLE_PRESCRIPTION";
  MEDICAL_CERTIFICATE: "MEDICAL_CERTIFICATE";
  EXAM_REQUEST: "EXAM_REQUEST";
  CLINICAL_REPORT: "CLINICAL_REPORT";
}>;

export const ISSUED_DOCUMENT_TYPE_ORDER: readonly [
  "SIMPLE_PRESCRIPTION",
  "MEDICAL_CERTIFICATE",
  "EXAM_REQUEST",
  "CLINICAL_REPORT"
];

export type IssuedDocumentType =
  | "SIMPLE_PRESCRIPTION"
  | "MEDICAL_CERTIFICATE"
  | "EXAM_REQUEST"
  | "CLINICAL_REPORT";

export const ISSUED_DOCUMENT_TYPE_LABELS: Readonly<Record<IssuedDocumentType, string>>;
export const ISSUED_DOCUMENT_TYPE_DESCRIPTIONS: Readonly<Record<IssuedDocumentType, string>>;

export interface IssuedDocumentTypeLimits {
  itemsMax: number;
  medication: number;
  presentation: number;
  posology: number;
  quantity: number;
  guidance: number;
  leaveDaysMax: number;
  examsMax: number;
  exam: number;
  clinicalIndication: number;
  addressee: number;
  bodyText: number;
}

export const ISSUED_DOCUMENT_TYPE_LIMITS: Readonly<
  Record<IssuedDocumentType, IssuedDocumentTypeLimits>
>;

export type IssuedDocumentPrescriptionItem = {
  medication: string;
  presentation: string;
  posology: string;
  quantity: string;
};

export type IssuedDocumentContentNormalized =
  | { items: IssuedDocumentPrescriptionItem[]; guidance: string }
  | { bodyText: string; leaveDays: number | null }
  | { exams: string[]; clinicalIndication: string }
  | { addressee: string; bodyText: string };

export type IssuedDocumentContentError =
  | "TYPE_INVALID"
  | "CONTENT_INVALID"
  | "CONTENT_UNKNOWN_FIELD"
  | "CONTENT_FIELD_INVALID"
  | "CONTENT_EMPTY";

export function isIssuedDocumentType(value: unknown): value is IssuedDocumentType;

export function canonicalizeIssuedDocumentContent(
  type: unknown,
  raw: unknown
):
  | { ok: true; canonical: string; normalized: IssuedDocumentContentNormalized }
  | { ok: false; code: IssuedDocumentContentError };

export function parseIssuedDocumentCanonicalContent(
  type: unknown,
  canonical: unknown
): IssuedDocumentContentNormalized | null;
