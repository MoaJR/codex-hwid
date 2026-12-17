/**
 * Resolução pura do provedor de storage privado (Gate G3 / Fase 6C).
 *
 * - `vercel-blob`: exige credencial de ambiente (`BLOB_READ_WRITE_TOKEN` ou
 *   `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`). Nunca recebe credencial do cliente ou do banco.
 * - `local`: apenas para desenvolvimento/testes com dados fictícios; nunca em
 *   `VERCEL_ENV=production` nem `NODE_ENV=production`.
 * - Em produção sem credencial válida retorna `null` (fail closed): o upload responde
 *   indisponível em vez de gravar arquivo em local inseguro.
 */

export const PRIVATE_STORAGE_PROVIDERS = Object.freeze({
  VERCEL_BLOB: "vercel-blob",
  LOCAL: "local",
});

export function hasVercelBlobCredentials(env = process.env) {
  const readWriteToken = String(env?.BLOB_READ_WRITE_TOKEN ?? "").trim();
  if (readWriteToken.length > 0) return true;
  const storeId = String(env?.BLOB_STORE_ID ?? "").trim();
  const oidcToken = String(env?.VERCEL_OIDC_TOKEN ?? "").trim();
  return storeId.length > 0 && oidcToken.length > 0;
}

export function isProductionStorageEnvironment(env = process.env) {
  return env?.VERCEL_ENV === "production" || env?.NODE_ENV === "production";
}

/**
 * @param {Record<string, string | undefined>} [env]
 * @returns {"vercel-blob" | "local" | null}
 */
export function resolvePrivateStorageProvider(env = process.env) {
  const configured = String(env?.PRIVATE_STORAGE_PROVIDER ?? "").trim().toLowerCase();
  const productionLike = isProductionStorageEnvironment(env);

  if (configured === PRIVATE_STORAGE_PROVIDERS.LOCAL) {
    return productionLike ? null : PRIVATE_STORAGE_PROVIDERS.LOCAL;
  }

  if (configured === PRIVATE_STORAGE_PROVIDERS.VERCEL_BLOB) {
    return hasVercelBlobCredentials(env) ? PRIVATE_STORAGE_PROVIDERS.VERCEL_BLOB : null;
  }

  if (configured === "") {
    if (hasVercelBlobCredentials(env)) return PRIVATE_STORAGE_PROVIDERS.VERCEL_BLOB;
    return productionLike ? null : PRIVATE_STORAGE_PROVIDERS.LOCAL;
  }

  return null;
}
