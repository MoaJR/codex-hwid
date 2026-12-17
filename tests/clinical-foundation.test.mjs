import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  CLINICAL_ENVELOPE_ALGORITHM,
  buildClinicalEnvelopeAad,
  decryptClinicalText,
  encryptClinicalText,
  parseClinicalEncryptionKey,
  parseClinicalKeyVersion,
  sha256Hex,
  sha256HexBytes,
} from "../src/modules/clinical/crypto.mjs";
import {
  PRIVATE_DOCUMENT_MAX_BYTES,
  buildPrivateDocumentStorageKey,
  detectPrivateDocumentMimeType,
  extensionForPrivateDocumentMimeType,
  isSafePrivateDocumentStorageKey,
  validatePrivateDocumentUpload,
} from "../src/modules/clinical/document-files.mjs";
import { resolvePrivateStorageProvider } from "../src/modules/clinical/storage-config.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const KEY_A = Buffer.alloc(32, 7);
const KEY_B = Buffer.alloc(32, 9);
const RAW_KEY_A = KEY_A.toString("base64");

const PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

test("criptografia clínica: envelope AES-256-GCM faz round-trip e autentica contexto", () => {
  const aad = buildClinicalEnvelopeAad({
    resourceType: "ClinicalEncounter",
    resourceId: "enc-1",
    field: "narrative",
  });
  const envelope = encryptClinicalText("Humor estável, sono preservado.", {
    key: KEY_A,
    keyVersion: 2,
    aad,
  });

  assert.equal(envelope.algorithm, CLINICAL_ENVELOPE_ALGORITHM);
  assert.equal(envelope.keyVersion, 2);
  assert.notEqual(envelope.ciphertext, "Humor estável, sono preservado.");
  assert.equal(
    decryptClinicalText(envelope, { key: KEY_A, aad }),
    "Humor estável, sono preservado."
  );

  // IV nunca se repete no mesmo texto
  const other = encryptClinicalText("Humor estável, sono preservado.", { key: KEY_A, aad });
  assert.notEqual(other.iv, envelope.iv);

  // Ciphertext adulterado, chave errada e AAD trocado falham fechado
  const tampered = {
    ...envelope,
    ciphertext: Buffer.from("outro conteúdo", "utf8").toString("base64"),
  };
  assert.throws(() => decryptClinicalText(tampered, { key: KEY_A, aad }), /CLINICAL_DECRYPT_FAILED/);
  assert.throws(
    () => decryptClinicalText(envelope, { key: KEY_B, aad }),
    /CLINICAL_DECRYPT_FAILED/
  );
  assert.throws(
    () =>
      decryptClinicalText(envelope, {
        key: KEY_A,
        aad: buildClinicalEnvelopeAad({
          resourceType: "ClinicalEncounter",
          resourceId: "enc-2",
          field: "narrative",
        }),
      }),
    /CLINICAL_DECRYPT_FAILED/
  );

  // Propaganda de erro nunca carrega o texto claro
  try {
    decryptClinicalText(envelope, { key: KEY_B, aad });
  } catch (err) {
    assert.equal(err.message.includes("Humor"), false);
  }
});

test("chave clínica: aceita apenas base64 de 32 bytes e nunca ecoa o segredo", () => {
  assert.equal(parseClinicalEncryptionKey(RAW_KEY_A)?.length, 32);
  assert.equal(parseClinicalEncryptionKey(`  ${RAW_KEY_A}  `)?.length, 32);
  assert.equal(parseClinicalEncryptionKey(""), null);
  assert.equal(parseClinicalEncryptionKey("não-base64"), null);
  assert.equal(parseClinicalEncryptionKey(Buffer.alloc(16, 1).toString("base64")), null);
  assert.equal(parseClinicalEncryptionKey(12345), null);

  assert.equal(parseClinicalKeyVersion(undefined), 1);
  assert.equal(parseClinicalKeyVersion("3"), 3);
  assert.equal(parseClinicalKeyVersion(0), 1);
  assert.equal(parseClinicalKeyVersion("abc"), 1);

  assert.throws(
    () => encryptClinicalText("texto", { key: Buffer.alloc(16, 1), aad: "a" }),
    /CLINICAL_KEY_INVALID/
  );
  assert.throws(() => encryptClinicalText("texto", { key: KEY_A, aad: "" }), /CLINICAL_AAD_INVALID/);
  assert.throws(() => buildClinicalEnvelopeAad({ resourceType: "X", resourceId: "", field: "f" }));
});

test("integridade: SHA-256 determinístico para texto canônico e bytes binários", () => {
  assert.equal(sha256Hex("conteúdo"), sha256Hex("conteúdo"));
  assert.match(sha256Hex("conteúdo"), /^[0-9a-f]{64}$/);
  assert.notEqual(sha256Hex("conteúdo"), sha256Hex("conteudo"));
  assert.match(sha256HexBytes(PDF_BYTES), /^[0-9a-f]{64}$/);
  assert.notEqual(sha256HexBytes(PDF_BYTES), sha256HexBytes(PNG_BYTES));
  assert.throws(() => sha256Hex(null), /CLINICAL_CONTENT_INVALID/);
  assert.throws(() => sha256HexBytes("não-bytes"), /CLINICAL_CONTENT_INVALID/);
});

test("documentos privados: aceita só PDF/JPEG/PNG reais e rejeita HTML/SVG/executáveis", () => {
  assert.equal(detectPrivateDocumentMimeType(PDF_BYTES), "application/pdf");
  assert.equal(detectPrivateDocumentMimeType(PNG_BYTES), "image/png");
  assert.equal(detectPrivateDocumentMimeType(JPEG_BYTES), "image/jpeg");

  const htmlBytes = new Uint8Array(Buffer.from("<html><script>alert(1)</script></html>"));
  const svgBytes = new Uint8Array(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
  const exeBytes = new Uint8Array([0x4d, 0x5a, 0x90, 0x00]); // MZ

  assert.equal(detectPrivateDocumentMimeType(htmlBytes), null);
  assert.equal(detectPrivateDocumentMimeType(svgBytes), null);
  assert.equal(detectPrivateDocumentMimeType(exeBytes), null);

  assert.equal(
    validatePrivateDocumentUpload({ declaredMimeType: "application/pdf", bytes: PDF_BYTES }).ok,
    true
  );
  assert.deepEqual(
    validatePrivateDocumentUpload({ declaredMimeType: "image/png", bytes: PDF_BYTES }),
    { ok: false, code: "MIME_MISMATCH" }
  );
  assert.deepEqual(
    validatePrivateDocumentUpload({ declaredMimeType: "text/html", bytes: htmlBytes }),
    { ok: false, code: "UNSUPPORTED_MEDIA_TYPE" }
  );
  assert.deepEqual(
    validatePrivateDocumentUpload({
      declaredMimeType: "application/pdf",
      bytes: new Uint8Array(),
    }),
    { ok: false, code: "EMPTY_FILE" }
  );

  const tooBig = new Uint8Array(PRIVATE_DOCUMENT_MAX_BYTES + 1);
  tooBig.set(PDF_BYTES);
  assert.deepEqual(
    validatePrivateDocumentUpload({ declaredMimeType: "application/pdf", bytes: tooBig }),
    { ok: false, code: "FILE_TOO_LARGE" }
  );

  assert.equal(extensionForPrivateDocumentMimeType("application/pdf"), "pdf");
  assert.equal(extensionForPrivateDocumentMimeType("image/jpeg"), "jpg");
  assert.equal(extensionForPrivateDocumentMimeType("text/html"), null);
});

test("chave de armazenamento é opaca, sem PII e restrita ao padrão UUID", () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  const key = buildPrivateDocumentStorageKey({ mimeType: "application/pdf", id });
  assert.equal(key, `private-documents/${id}.pdf`);
  assert.equal(isSafePrivateDocumentStorageKey(key), true);
  assert.equal(buildPrivateDocumentStorageKey({ mimeType: "text/html", id }), null);
  assert.equal(
    buildPrivateDocumentStorageKey({ mimeType: "application/pdf", id: "../../etc/passwd" }),
    null
  );
  assert.equal(isSafePrivateDocumentStorageKey("private-documents/../../segredo.pdf"), false);
  assert.equal(isSafePrivateDocumentStorageKey("private-documents/joao-silva.pdf"), false);
});

test("storage privado: Vercel Blob com credencial; local proibido em produção; fail closed sem credencial", () => {
  assert.equal(resolvePrivateStorageProvider({ NODE_ENV: "development" }), "local");
  assert.equal(
    resolvePrivateStorageProvider({ NODE_ENV: "production" }),
    null,
    "produção sem credencial de Vercel Blob precisa falhar fechado"
  );
  assert.equal(
    resolvePrivateStorageProvider({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      BLOB_READ_WRITE_TOKEN: "token-de-teste",
    }),
    "vercel-blob"
  );
  assert.equal(
    resolvePrivateStorageProvider({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      BLOB_STORE_ID: "store",
      VERCEL_OIDC_TOKEN: "oidc",
    }),
    "vercel-blob"
  );
  assert.equal(
    resolvePrivateStorageProvider({
      NODE_ENV: "production",
      VERCEL_ENV: "production",
      PRIVATE_STORAGE_PROVIDER: "local",
    }),
    null,
    "provedor local nunca é aceito em produção"
  );
  assert.equal(
    resolvePrivateStorageProvider({
      NODE_ENV: "development",
      PRIVATE_STORAGE_PROVIDER: "vercel-blob",
    }),
    null,
    "vercel-blob sem credencial falha fechado"
  );
  assert.equal(
    resolvePrivateStorageProvider({ NODE_ENV: "development", PRIVATE_STORAGE_PROVIDER: "outro" }),
    null
  );
});


test("contratos do cofre privado: escopo do paciente, upload validado e entrega sem URL pública", () => {
  const store = read("src/modules/clinical/documents-store.ts");
  const uploadRoute = read("src/app/api/paciente/documents/route.ts");
  const downloadRoute = read("src/app/api/paciente/documents/[id]/download/route.ts");
  const adapter = read("src/providers/storage/private-storage.ts");
  const schema = read("prisma/schema.prisma");
  const migration = read("prisma/migrations/20261217190000_add_private_document/migration.sql");

  // Nenhuma identidade de paciente vem do cliente
  assert.doesNotMatch(uploadRoute, /patientId/);
  assert.doesNotMatch(downloadRoute, /patientId/);
  assert.match(store, /patient:\s*\{\s*userId:\s*actor\.userId\s*\}/);
  assert.match(store, /where:\s*\{\s*userId:\s*actor\.userId\s*\}/);

  // Controles de fronteira HTTP
  assert.match(uploadRoute, /validateCanonicalOrigin\(request\)/);
  assert.match(uploadRoute, /consumeApiRateLimit\(/);
  assert.match(uploadRoute, /getVerifiedActor\(request\.headers\)/);
  assert.match(uploadRoute, /multipart\/form-data/);
  assert.match(downloadRoute, /getVerifiedActor\(request\.headers\)/);
  assert.match(downloadRoute, /Content-Disposition/);
  assert.match(downloadRoute, /attachment/);
  assert.match(downloadRoute, /nosniff/);
  assert.match(downloadRoute, /private, no-store/);
  assert.doesNotMatch(downloadRoute, /storageKey/);

  // Auditoria sem conteúdo clínico
  assert.match(store, /PRIVATE_DOCUMENT_UPLOADED/);
  assert.match(store, /PRIVATE_DOCUMENT_DOWNLOADED/);
  assert.match(store, /PRIVATE_DOCUMENT_DOWNLOAD_DENIED/);
  assert.doesNotMatch(store, /console\.log/);

  // Adapter: Vercel Blob privado, sem URL pública persistida
  assert.match(adapter, /access:\s*"private"/);
  assert.match(adapter, /useCache:\s*false/);
  assert.match(adapter, /PRIVATE_STORAGE_NOT_CONFIGURED/);
  assert.doesNotMatch(adapter, /console\.log/);

  // Schema e migration: integridade e integridade referencial preservada
  assert.match(schema, /model PrivateDocument \{/);
  assert.match(schema, /onDelete: Restrict/);
  assert.match(migration, /CHECK \("sizeBytes" > 0\)/);
  assert.match(
    migration,
    /CHECK \("mimeType" IN \('application\/pdf', 'image\/jpeg', 'image\/png'\)\)/
  );
  assert.match(migration, /CHECK \("sha256" ~ '\^\[0-9a-f\]\{64\}\$'\)/);
  assert.doesNotMatch(migration, /DROP |TRUNCATE|DELETE FROM/i);
});

