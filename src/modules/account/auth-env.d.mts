export interface AuthEnvValidation {
  enabledFlag: boolean;
  databaseConfigured: boolean;
  secretValid: boolean;
  baseUrlValid: boolean;
  baseUrlLoopback: boolean;
  canonicalOrigin: string | null;
  ready: boolean;
}

export function cleanEnvValue(raw: unknown): string;
export function isLoopbackHostname(hostname: string): boolean;
export function isDatabaseUrlConfigured(rawUrl: unknown): boolean;
export function getNormalizedAuthSecret(
  env?: Record<string, string | undefined>
): string;
export function evaluateAuthEnvironment(
  env?: Record<string, string | undefined>
): AuthEnvValidation;
