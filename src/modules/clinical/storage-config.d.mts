export const PRIVATE_STORAGE_PROVIDERS: Readonly<{
  VERCEL_BLOB: "vercel-blob";
  LOCAL: "local";
}>;

export type PrivateStorageProviderName = "vercel-blob" | "local";

export function hasVercelBlobCredentials(
  env?: Record<string, string | undefined>
): boolean;

export function isProductionStorageEnvironment(
  env?: Record<string, string | undefined>
): boolean;

export function resolvePrivateStorageProvider(
  env?: Record<string, string | undefined>
): PrivateStorageProviderName | null;
