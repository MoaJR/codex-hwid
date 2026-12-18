import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ROLES } from "../src/modules/access/policy.mjs";
import { PANEL_MODULES } from "../src/modules/account/panel-access.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const PAGE = "src/app/painel/documentos/page.tsx";
const WORKSPACE = "src/components/clinical/patient-documents-workspace.tsx";
const LOADING = "src/app/painel/documentos/loading.tsx";

test("módulo /painel/documentos pertence só ao paciente e é o único a expor o cofre", () => {
  const documents = PANEL_MODULES.find((mod) => mod.id === "documents");
  assert.ok(documents, "módulo documents deve existir");
  assert.equal(documents.experience, "patient");
  assert.equal(documents.href, "/painel/documentos");
  assert.equal(documents.implemented, true);
  assert.deepEqual(documents.roles, [ROLES.PATIENT]);
  assert.equal(typeof documents.mobilePriority, "number");

  const exposing = PANEL_MODULES.filter((mod) => mod.href === "/painel/documentos");
  assert.equal(exposing.length, 1, "nenhum módulo duplicado pode apontar para o cofre do paciente");
});

test("página do cofre exige patient.document com titularidade derivada da sessão", () => {
  const page = read(PAGE);
  const guards = read("src/server/auth/guards.ts");
  const loading = read(LOADING);

  assert.match(
    page,
    /from "@\/components\/clinical\/patient-documents-workspace"/
  );
  assert.match(page, /requirePatientDocumentPage\(\)/);
  assert.match(page, /listOwnPatientDocuments\(actor\)/);
  assert.doesNotMatch(page, /searchParams|params\.patientId|body\.patientId/);
  assert.doesNotMatch(page, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(page, /["']use client["']/);

  assert.match(guards, /import "server-only";/);
  assert.match(
    guards,
    /canAccess\(actor, PERMISSIONS\.PATIENT_DOCUMENT, \{ patientUserId: actor\.userId \}\)/
  );

  assert.match(loading, /PanelLoadingSkeleton/);
  assert.doesNotMatch(loading, /["']use client["']/);
});

test("componente do cofre usa apenas os endpoints autenticados e estados acessíveis", () => {
  const source = read(WORKSPACE);

  // Endpoints e método de envio
  assert.match(source, /fetch\("\/api\/paciente\/documents",\s*\{\s*method:\s*"POST"/);
  assert.match(source, /fetch\(`\/api\/paciente\/documents\/\$\{item\.id\}\/download`/);
  assert.match(source, /new FormData\(\)/);
  assert.match(source, /body\.append\("file", file\)/);

  // Identidade nunca vem do cliente
  assert.doesNotMatch(source, /patientId/);

  // Allowlist e limite compartilhados com o domínio
  assert.match(source, /PRIVATE_DOCUMENT_MAX_BYTES/);
  assert.match(source, /PRIVATE_DOCUMENT_MIME_TYPES/);
  assert.match(source, /accept=\{ACCEPTED_MIME_TYPES\.join\(","\)\}/);

  // Download sem URL pública persistida e sem vazamento de identificador na tela
  assert.match(source, /URL\.createObjectURL/);
  assert.match(source, /URL\.revokeObjectURL/);
  assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(source, /localStorage|sessionStorage/);
  assert.doesNotMatch(source, /fileName/);
  assert.doesNotMatch(
    source,
    /anchor\.download\s*=\s*[^;]*item\.id/,
    "o nome do arquivo baixado não deve expor o identificador interno"
  );

  // Acessibilidade e estados explícitos
  assert.match(source, /role="alert"/);
  assert.match(source, /aria-live="polite"/);
  assert.match(source, /aria-busy=/);
  assert.match(source, /aria-invalid=/);
  assert.match(source, /aria-describedby=/);
  assert.match(source, /Ainda não enviou|ainda não enviou documentos/i);

  // Timezone fixo na apresentação
  assert.match(source, /America\/Sao_Paulo/);
});
