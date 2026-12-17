import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * Criptografia de envelope das narrativas clínicas (Fase 6A/6C).
 *
 * Módulo puro (sem banco, sem Next, sem env): recebe a chave já resolvida.
 * - Algoritmo: AES-256-GCM (AEAD) com IV aleatório de 12 bytes por operação.
 * - AAD (Associated Authenticated Data) vincula o texto cifrado ao recurso/campo,
 *   impedindo troca de envelope entre prontuários ou campos diferentes.
 * - Nenhuma função aqui registra, imprime ou retorna a chave.
 */

export const CLINICAL_ENVELOPE_ALGORITHM = "aes-256-gcm";
export const CLINICAL_KEY_BYTES = 32;
export const CLINICAL_IV_BYTES = 12;
export const CLINICAL_AUTH_TAG_BYTES = 16;

/**
 * Resolve a chave de criptografia clínica a partir do segredo em base64.
 * Retorna `null` (fail closed) quando ausente, malformada ou com tamanho errado.
 * @param {unknown} raw
 * @returns {Buffer | null}
 */
export function parseClinicalEncryptionKey(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || !/^[A-Za-z0-9+/=]+$/.test(trimmed)) return null;
  let buffer;
  try {
    buffer = Buffer.from(trimmed, "base64");
  } catch {
    return null;
  }
  if (buffer.length !== CLINICAL_KEY_BYTES) return null;
  return buffer;
}

/**
 * Versão da chave (para rotação futura sem reescrever envelopes antigos).
 * @param {unknown} raw
 * @returns {number}
 */
export function parseClinicalKeyVersion(raw) {
  if (typeof raw === "number" && Number.isInteger(raw) && raw >= 1 && raw <= 999_999) {
    return raw;
  }
  if (typeof raw === "string" && /^[1-9][0-9]{0,5}$/.test(raw.trim())) {
    return Number(raw.trim());
  }
  return 1;
}

/**
 * Lê a chave e a versão exclusivamente do ambiente (nunca do cliente, banco ou log).
 * Retorna `null` (fail closed) quando a chave está ausente ou inválida.
 * @param {Record<string, string | undefined>} [env]
 * @returns {{ key: Buffer, keyVersion: number } | null}
 */
export function readClinicalEncryptionKey(env = process.env) {
  const key = parseClinicalEncryptionKey(env?.CLINICAL_ENCRYPTION_KEY);
  if (!key) return null;
  return { key, keyVersion: parseClinicalKeyVersion(env?.CLINICAL_ENCRYPTION_KEY_VERSION) };
}

/**
 * Monta o AAD canônico do envelope.
 * @param {{ scope?: string, resourceType: string, resourceId: string, field: string }} parts
 * @returns {string}
 */
export function buildClinicalEnvelopeAad(parts) {
  const scope = (parts.scope ?? "clinical").trim();
  const resourceType = String(parts.resourceType ?? "").trim();
  const resourceId = String(parts.resourceId ?? "").trim();
  const field = String(parts.field ?? "").trim();
  if (!resourceType || !resourceId || !field) {
    throw new Error("CLINICAL_AAD_INVALID");
  }
  return `${scope}:${resourceType}:${resourceId}:${field}`;
}

/**
 * @param {string} plaintext
 * @param {{ key: Buffer, keyVersion?: number, aad: string }} options
 */
export function encryptClinicalText(plaintext, options) {
  if (typeof plaintext !== "string") throw new Error("CLINICAL_PLAINTEXT_INVALID");
  const key = options?.key;
  if (!Buffer.isBuffer(key) || key.length !== CLINICAL_KEY_BYTES) {
    throw new Error("CLINICAL_KEY_INVALID");
  }
  const aad = options?.aad;
  if (typeof aad !== "string" || aad.trim().length === 0) {
    throw new Error("CLINICAL_AAD_INVALID");
  }
  const keyVersion = parseClinicalKeyVersion(options?.keyVersion);

  const iv = randomBytes(CLINICAL_IV_BYTES);
  const cipher = createCipheriv(CLINICAL_ENVELOPE_ALGORITHM, key, iv, {
    authTagLength: CLINICAL_AUTH_TAG_BYTES,
  });
  cipher.setAAD(Buffer.from(aad, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    algorithm: CLINICAL_ENVELOPE_ALGORITHM,
    keyVersion,
    iv: iv.toString("base64"),
    authTag: authTag.toString("base64"),
    ciphertext: ciphertext.toString("base64"),
  };
}

/**
 * @param {{ algorithm?: string, iv: string, authTag: string, ciphertext: string }} envelope
 * @param {{ key: Buffer, aad: string }} options
 * @returns {string}
 */
export function decryptClinicalText(envelope, options) {
  const key = options?.key;
  if (!Buffer.isBuffer(key) || key.length !== CLINICAL_KEY_BYTES) {
    throw new Error("CLINICAL_KEY_INVALID");
  }
  const aad = options?.aad;
  if (typeof aad !== "string" || aad.trim().length === 0) {
    throw new Error("CLINICAL_AAD_INVALID");
  }
  if (!envelope || typeof envelope !== "object") throw new Error("CLINICAL_ENVELOPE_INVALID");
  if (envelope.algorithm && envelope.algorithm !== CLINICAL_ENVELOPE_ALGORITHM) {
    throw new Error("CLINICAL_ENVELOPE_UNSUPPORTED_ALGORITHM");
  }

  let iv;
  let authTag;
  let ciphertext;
  try {
    iv = Buffer.from(String(envelope.iv ?? ""), "base64");
    authTag = Buffer.from(String(envelope.authTag ?? ""), "base64");
    ciphertext = Buffer.from(String(envelope.ciphertext ?? ""), "base64");
  } catch {
    throw new Error("CLINICAL_ENVELOPE_INVALID");
  }
  if (iv.length !== CLINICAL_IV_BYTES || authTag.length !== CLINICAL_AUTH_TAG_BYTES) {
    throw new Error("CLINICAL_ENVELOPE_INVALID");
  }

  try {
    const decipher = createDecipheriv(CLINICAL_ENVELOPE_ALGORITHM, key, iv, {
      authTagLength: CLINICAL_AUTH_TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(aad, "utf8"));
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch {
    throw new Error("CLINICAL_DECRYPT_FAILED");
  }
}

/**
 * SHA-256 (hex) de conteúdo canônico: integridade verificável do prontuário finalizado.
 * @param {string} value
 * @returns {string}
 */
export function sha256Hex(value) {
  if (typeof value !== "string") throw new Error("CLINICAL_CONTENT_INVALID");
  return createHash("sha256").update(value, "utf8").digest("hex");
}

/**
 * SHA-256 (hex) de bytes binários (documentos do cofre privado).
 * @param {Uint8Array} bytes
 * @returns {string}
 */
export function sha256HexBytes(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new Error("CLINICAL_CONTENT_INVALID");
  return createHash("sha256").update(Buffer.from(bytes)).digest("hex");
}
