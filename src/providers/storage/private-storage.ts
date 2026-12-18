import "server-only";
import os from "node:os";
import path from "node:path";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { isSafePrivateDocumentStorageKey } from "@/modules/clinical/document-files.mjs";
import {
  PRIVATE_STORAGE_PROVIDERS,
  resolvePrivateStorageProvider,
  type PrivateStorageProviderName,
} from "@/modules/clinical/storage-config.mjs";

/**
 * Adapter de storage privado de documentos clínicos (Fase 6C / Gate G3).
 *
 * - Provedor decidido em G3: Vercel Blob com `access: "private"`.
 * - A credencial vem exclusivamente do ambiente (`BLOB_READ_WRITE_TOKEN` ou
 *   `BLOB_STORE_ID` + `VERCEL_OIDC_TOKEN`) e nunca é exposta, logada ou persistida.
 * - Em produção sem credencial válida o adapter falha fechado (`null`).
 * - Em desenvolvimento/testes com dados fictícios, o provedor `local` grava fora
 *   de `public/`, em diretório privado do sistema.
 * - Não existe URL pública: a entrega é sempre por endpoint autenticado.
 */

export interface PutPrivateObjectInput {
  key: string;
  body: Uint8Array;
  contentType: string;
}

export function getPrivateStorageProviderName(): PrivateStorageProviderName | null {
  return resolvePrivateStorageProvider(process.env);
}

export function isPrivateStorageConfigured(): boolean {
  return getPrivateStorageProviderName() !== null;
}

function resolveLocalRoot(): string {
  const configured = process.env.CLINICAL_STORAGE_DIR?.trim();
  const root =
    configured && configured.length > 0
      ? configured
      : path.join(os.tmpdir(), "douglas-vaz-clinical-storage");
  return path.resolve(root);
}

function localPathFor(key: string): string {
  if (!isSafePrivateDocumentStorageKey(key)) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }
  const root = resolveLocalRoot();
  const resolved = path.resolve(root, key);
  if (!resolved.startsWith(`${root}${path.sep}`)) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }
  return resolved;
}

function requireProvider(): PrivateStorageProviderName {
  const provider = getPrivateStorageProviderName();
  if (!provider) {
    throw new Error("PRIVATE_STORAGE_NOT_CONFIGURED");
  }
  return provider;
}

export async function putPrivateObject(input: PutPrivateObjectInput): Promise<void> {
  const provider = requireProvider();
  if (!isSafePrivateDocumentStorageKey(input.key)) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }

  if (provider === PRIVATE_STORAGE_PROVIDERS.LOCAL) {
    const target = localPathFor(input.key);
    await mkdir(path.dirname(target), { recursive: true, mode: 0o700 });
    await writeFile(target, input.body, { mode: 0o600, flag: "wx" });
    return;
  }

  const { put } = await import("@vercel/blob");
  await put(input.key, Buffer.from(input.body), {
    access: "private",
    contentType: input.contentType,
    addRandomSuffix: false,
    allowOverwrite: false,
  });
}

export async function readPrivateObject(
  key: string
): Promise<ReadableStream<Uint8Array> | null> {
  const provider = requireProvider();
  if (!isSafePrivateDocumentStorageKey(key)) {
    throw new Error("PRIVATE_STORAGE_KEY_INVALID");
  }

  if (provider === PRIVATE_STORAGE_PROVIDERS.LOCAL) {
    try {
      const buffer = await readFile(localPathFor(key));
      return new Response(new Uint8Array(buffer)).body;
    } catch {
      return null;
    }
  }

  const { get } = await import("@vercel/blob");
  const result = await get(key, { access: "private", useCache: false });
  if (!result || result.statusCode !== 200 || !result.stream) {
    return null;
  }
  return result.stream;
}

/** Remoção best-effort usada apenas para desfazer upload órfão quando a gravação falha. */
export async function removePrivateObject(key: string): Promise<void> {
  const provider = requireProvider();
  if (!isSafePrivateDocumentStorageKey(key)) return;

  try {
    if (provider === PRIVATE_STORAGE_PROVIDERS.LOCAL) {
      await unlink(localPathFor(key));
      return;
    }
    const { del } = await import("@vercel/blob");
    await del(key);
  } catch {
    // Limpeza best-effort: nunca propaga detalhes do provedor.
  }
}
