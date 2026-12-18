import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canAccess, PERMISSIONS, ROLES } from "../src/modules/access/policy.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const STORE = "src/modules/clinical/documents-store.ts";
const ROUTE_HELPER = "src/server/http/clinical-route.ts";
const LIST_ROUTE = "src/app/api/clinical/patients/[patientId]/documents/route.ts";
const DOWNLOAD_ROUTE = "src/app/api/clinical/documents/[id]/download/route.ts";
const COMPONENT = "src/components/clinical/doctor-patient-documents.tsx";
const LIST_PAGE = "src/app/painel/prontuarios/(lista)/page.tsx";

test("leitura do cofre clínico pelo médico depende de clinical.read (exclusivo de DOCTOR)", () => {
  const titular = { userId: "douglas-id", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const doctor = { userId: "doctor-1", roles: [ROLES.DOCTOR] };
  const isolatedAdmin = { userId: "admin-only", roles: [ROLES.ADMIN] };
  const secretary = { userId: "sec-1", roles: [ROLES.SECRETARY] };
  const patient = { userId: "patient-1", roles: [ROLES.PATIENT] };

  assert.equal(canAccess(titular, PERMISSIONS.CLINICAL_READ), true);
  assert.equal(canAccess(doctor, PERMISSIONS.CLINICAL_READ), true);
  for (const actor of [isolatedAdmin, secretary, patient, null]) {
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_READ), false);
  }

  // O cofre do paciente continua exclusivo do próprio paciente; o médico não usa patient.document.
  assert.equal(
    canAccess(titular, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "douglas-id" }),
    false
  );
});

test("rotas clínicas do cofre derivam sessão, aplicam rate limit e validam UUID do paciente", () => {
  const helper = read(ROUTE_HELPER);
  const list = read(LIST_ROUTE);
  const download = read(DOWNLOAD_ROUTE);

  // Helper: mapeamento estável sem detalhe interno
  assert.match(helper, /export function clinicalDocumentErrorResponse/);
  for (const code of ["FORBIDDEN", "NOT_FOUND", "STEP_UP_REQUIRED", "STORAGE_UNAVAILABLE"]) {
    assert.match(helper, new RegExp(`case "${code}":`), `código ${code} precisa de mapeamento`);
  }
  assert.doesNotMatch(helper, /console\.(log|error|warn)/);

  // Listagem: sessão + permissão DOCTOR, UUID estrito e rate limit
  assert.match(list, /requireClinicalActor\(request, "read"\)/);
  assert.match(list, /z\.string\(\)\.uuid\(\)/);
  assert.match(list, /enforceClinicalRateLimit\(\s*"clinical:patient-document-list"/);
  assert.match(list, /listPatientDocumentsForDoctor\(auth\.actor, \{ patientId: rawPatientId \}\)/);
  assert.match(list, /clinicalJson\(\{ ok: true, items: res\.data \}, 200\)/);
  assert.match(list, /clinicalDocumentErrorResponse\(res\.code\)/);

  // Download: sessão + permissão DOCTOR, rate limit e ausência de identidade vinda do cliente
  assert.match(download, /requireClinicalActor\(request, "read"\)/);
  assert.match(download, /enforceClinicalRateLimit\("clinical:document-download", auth\.actor, 60\)/);
  assert.match(download, /openPatientDocumentForDoctor\(auth\.actor, id\)/);
  assert.doesNotMatch(download, /patientId/);
  assert.doesNotMatch(download, /storageKey/);
  assert.match(download, /Content-Disposition/);
  assert.match(download, /attachment/);
  assert.match(download, /nosniff/);
  assert.match(download, /private, no-store/);

  // Nenhuma rota registra log ou acessa Prisma diretamente
  for (const source of [list, download]) {
    assert.doesNotMatch(source, /console\.(log|error|warn)/);
    assert.doesNotMatch(source, /prisma\./);
  }
});

test("download do documento exige sessão fresca (G4-A), allowlist e auditoria sem PII", () => {
  const store = read(STORE);

  // Autorização e step-up no domínio
  assert.match(store, /canAccess\(actor, PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(store, /isClinicalStepUpFresh\(session\?\.clinicalStepUpAt \?\? null\)/);
  assert.match(store, /async function hasFreshClinicalStepUp/);
  assert.match(
    store,
    /if \(!\(await hasFreshClinicalStepUp\(actor\)\)\) \{\s*return \{ ok: false, code: "STEP_UP_REQUIRED" \};/
  );

  // Listagem usa allowlist sem storageKey nem conteúdo
  const dtoBlock = store.slice(
    store.indexOf("export interface PrivateDocumentDto"),
    store.indexOf("const UUID_PATTERN")
  );
  assert.doesNotMatch(dtoBlock, /storageKey/);
  assert.match(dtoBlock, /kind: "EXAM_UPLOAD" \| "ISSUED_DOCUMENT"/);
  assert.match(
    store,
    /prisma\.privateDocument\.findMany\(\{\s*where: \{ patientId: patient\.id \},\s*select: DOCUMENT_SELECT,/
  );

  // Documento inexistente responde NOT_FOUND (sem revelar recurso) e é auditado
  assert.match(store, /source: "DOCTOR_DOCUMENT_DOWNLOAD"/);
  assert.match(store, /PRIVATE_DOCUMENT_DOWNLOADED/);
  assert.match(store, /PRIVATE_DOCUMENT_DOWNLOAD_DENIED/);
  assert.match(store, /if \(!row\) \{/);
  assert.doesNotMatch(store, /console\.(log|error|warn)/);
});

test("UI do médico baixa por endpoint autenticado com step-up e sem enviar patientId", () => {
  const component = read(COMPONENT);
  const listPage = read(LIST_PAGE);

  assert.match(component, /fetch\(`\/api\/clinical\/documents\/\$\{item\.id\}\/download`/);
  assert.doesNotMatch(component, /patientId/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(component, /localStorage|sessionStorage/);
  assert.match(component, /ClinicalStepUpForm/);
  assert.match(component, /STEP_UP_REQUIRED/);
  assert.match(component, /role="alert"/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /aria-busy=/);
  assert.match(component, /Baixar documento de/);

  // Página: guard clínico já existente + seção renderizada só com paciente selecionado
  assert.match(listPage, /requirePermissionPage\(PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(listPage, /listPatientDocumentsForDoctor\(actor, \{/);
  assert.match(listPage, /DoctorPatientDocuments/);
  assert.match(listPage, /initialItems=\{patientDocuments\}/);
});
