export const PRIVATE_DOCUMENT_MAX_BYTES: 10485760;

export const PRIVATE_DOCUMENT_MIME_TYPES: Readonly<{
  "application/pdf": "pdf";
  "image/jpeg": "jpg";
  "image/png": "png";
}>;

export type PrivateDocumentMimeType =
  | "application/pdf"
  | "image/jpeg"
  | "image/png";

export type PrivateDocumentValidationCode =
  | "EMPTY_FILE"
  | "FILE_TOO_LARGE"
  | "UNSUPPORTED_MEDIA_TYPE"
  | "MIME_MISMATCH";

export function detectPrivateDocumentMimeType(bytes: unknown): PrivateDocumentMimeType | null;
export function extensionForPrivateDocumentMimeType(mimeType: unknown): string | null;
export function validatePrivateDocumentUpload(input: {
  declaredMimeType?: unknown;
  bytes?: unknown;
}):
  | { ok: true; mimeType: PrivateDocumentMimeType; extension: string; sizeBytes: number }
  | { ok: false; code: PrivateDocumentValidationCode };
export function buildPrivateDocumentStorageKey(input: {
  mimeType: unknown;
  id: unknown;
}): string | null;
export function isSafePrivateDocumentStorageKey(key: unknown): boolean;
