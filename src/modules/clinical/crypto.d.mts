export const CLINICAL_ENVELOPE_ALGORITHM: "aes-256-gcm";
export const CLINICAL_KEY_BYTES: 32;
export const CLINICAL_IV_BYTES: 12;
export const CLINICAL_AUTH_TAG_BYTES: 16;

export interface ClinicalEnvelope {
  algorithm: string;
  keyVersion: number;
  iv: string;
  authTag: string;
  ciphertext: string;
}

export function parseClinicalEncryptionKey(raw: unknown): Buffer | null;
export function parseClinicalKeyVersion(raw: unknown): number;
export function readClinicalEncryptionKey(
  env?: Record<string, string | undefined>
): { key: Buffer; keyVersion: number } | null;
export function buildClinicalEnvelopeAad(parts: {
  scope?: string;
  resourceType: string;
  resourceId: string;
  field: string;
}): string;

export function encryptClinicalText(
  plaintext: string,
  options: { key: Buffer; keyVersion?: number; aad: string }
): ClinicalEnvelope;

export function decryptClinicalText(
  envelope: Partial<ClinicalEnvelope> | null | undefined,
  options: { key: Buffer; aad: string }
): string;

export function sha256Hex(value: string): string;
export function sha256HexBytes(bytes: Uint8Array): string;
