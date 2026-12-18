/**
 * Validação pura de arquivos do cofre privado (Fase 6C).
 *
 * Regras (docs/ROADMAP_CLINICAL.md §3, Fase 6C):
 * - Tipos permitidos: application/pdf, image/jpeg, image/png.
 * - A assinatura binária (magic bytes) precisa bater com o tipo declarado.
 * - HTML/SVG/executáveis e qualquer outro tipo são rejeitados (previne Stored XSS).
 * - Nenhum nome de arquivo original é aceito ou armazenado (evita PII no banco).
 */

export const PRIVATE_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024; // 10 MiB

export const PRIVATE_DOCUMENT_MIME_TYPES = Object.freeze({
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
});

const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_SIGNATURE = [0xff, 0xd8, 0xff];

function matchesSignature(bytes, signature) {
  if (bytes.length < signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[i] !== signature[i]) return false;
  }
  return true;
}

/**
 * Detecta o tipo real do arquivo pela assinatura binária.
 * @param {unknown} bytes
 * @returns {"application/pdf" | "image/jpeg" | "image/png" | null}
 */
export function detectPrivateDocumentMimeType(bytes) {
  if (!(bytes instanceof Uint8Array)) return null;
  if (matchesSignature(bytes, PDF_SIGNATURE)) return "application/pdf";
  if (matchesSignature(bytes, PNG_SIGNATURE)) return "image/png";
  if (matchesSignature(bytes, JPEG_SIGNATURE)) return "image/jpeg";
  return null;
}

/**
 * @param {unknown} mimeType
 * @returns {string | null}
 */
export function extensionForPrivateDocumentMimeType(mimeType) {
  if (typeof mimeType !== "string") return null;
  return PRIVATE_DOCUMENT_MIME_TYPES[mimeType] ?? null;
}

/**
 * @param {{ declaredMimeType?: unknown, bytes?: unknown }} input
 * @returns {{ ok: true, mimeType: string, extension: string, sizeBytes: number }
 *   | { ok: false, code: "EMPTY_FILE" | "FILE_TOO_LARGE" | "UNSUPPORTED_MEDIA_TYPE" | "MIME_MISMATCH" }}
 */
export function validatePrivateDocumentUpload(input) {
  const bytes = input?.bytes;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
    return { ok: false, code: "EMPTY_FILE" };
  }
  if (bytes.byteLength > PRIVATE_DOCUMENT_MAX_BYTES) {
    return { ok: false, code: "FILE_TOO_LARGE" };
  }

  const detected = detectPrivateDocumentMimeType(bytes);
  if (!detected) {
    return { ok: false, code: "UNSUPPORTED_MEDIA_TYPE" };
  }

  const declaredRaw = typeof input?.declaredMimeType === "string" ? input.declaredMimeType : "";
  const declared = declaredRaw.split(";")[0].trim().toLowerCase();
  if (declared && declared !== "application/octet-stream" && declared !== detected) {
    return { ok: false, code: "MIME_MISMATCH" };
  }

  return {
    ok: true,
    mimeType: detected,
    extension: PRIVATE_DOCUMENT_MIME_TYPES[detected],
    sizeBytes: bytes.byteLength,
  };
}

const SAFE_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Chave de armazenamento opaca: sem nome de paciente, sem nome de arquivo original.
 * @param {{ mimeType: unknown, id: unknown }} input
 * @returns {string | null}
 */
export function buildPrivateDocumentStorageKey(input) {
  const extension = extensionForPrivateDocumentMimeType(input?.mimeType);
  const id = typeof input?.id === "string" ? input.id.trim() : "";
  if (!extension || !SAFE_UUID_PATTERN.test(id)) return null;
  return `private-documents/${id.toLowerCase()}.${extension}`;
}

/**
 * @param {unknown} key
 * @returns {boolean}
 */
export function isSafePrivateDocumentStorageKey(key) {
  return (
    typeof key === "string" &&
    /^private-documents\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(pdf|jpg|png)$/.test(
      key
    )
  );
}
