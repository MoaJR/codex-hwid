import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PERMISSIONS, ROLES, canAccess } from "../src/modules/access/policy.mjs";
import { PANEL_MODULES } from "../src/modules/account/panel-access.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const ROUTES = {
  list: "src/app/api/clinical/encounters/route.ts",
  detail: "src/app/api/clinical/encounters/[id]/route.ts",
  finalize: "src/app/api/clinical/encounters/[id]/finalize/route.ts",
  addendums: "src/app/api/clinical/encounters/[id]/addendums/route.ts",
};

const CLINICAL_ROUTE_HELPER = "src/server/http/clinical-route.ts";
const RECORDS_UI = "src/modules/clinical/records-ui.ts";

test("rotas HTTP do PEP existem e aplicam origem canônica, sessão, permissão DOCTOR, rate limit e schema estrito", () => {
  const helper = read(CLINICAL_ROUTE_HELPER);

  // Sessão e autorização sempre derivadas do servidor
  assert.match(helper, /import "server-only";/);
  assert.match(helper, /getVerifiedActor\(request\.headers\)/);
  assert.match(helper, /canAccess\(actor, PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(helper, /PERMISSIONS\.CLINICAL_WRITE/);
  assert.match(helper, /consumeApiRateLimit\(/);
  assert.match(helper, /"Cache-Control": "no-store"/);

  // Lista/criação: leitura e escrita com validação de UUID e body limitado
  const list = read(ROUTES.list);
  assert.match(list, /requireClinicalActor\(request, "read"\)/);
  assert.match(list, /requireClinicalActor\(request, "write"\)/);
  assert.match(list, /validateCanonicalOrigin\(request\)/);
  assert.match(list, /readBoundedJson\(request, 1024\)/);
  assert.match(list, /z\.string\(\)\.uuid\(\)/);
  assert.match(list, /\.strict\(\)/);

  // Detalhe: abertura com step-up e rascunho com versão otimista
  const detail = read(ROUTES.detail);
  assert.match(detail, /requireClinicalActor\(request, "read"\)/);
  assert.match(detail, /requireClinicalActor\(request, "write"\)/);
  assert.match(detail, /validateCanonicalOrigin\(request\)/);
  assert.match(detail, /readBoundedJson\(request, MAX_DRAFT_BODY_BYTES\)/);
  assert.match(detail, /\.strict\(\)/);
  assert.match(detail, /openClinicalEncounter\(auth\.actor, id\)/);
  assert.match(detail, /saveClinicalEncounterDraft\(auth\.actor, id, parsed\.data\)/);
  assert.match(detail, /version: z\.number\(\)\.int\(\)\.min\(1\)/);

  // Finalização e adendos: mutações com origem, body limitado e schema estrito
  const finalize = read(ROUTES.finalize);
  assert.match(finalize, /requireClinicalActor\(request, "write"\)/);
  assert.match(finalize, /validateCanonicalOrigin\(request\)/);
  assert.match(finalize, /readBoundedJson\(request, 512\)/);
  assert.match(finalize, /\.strict\(\)/);
  assert.match(finalize, /finalizeClinicalEncounter\(auth\.actor, id, parsed\.data\)/);

  const addendums = read(ROUTES.addendums);
  assert.match(addendums, /requireClinicalActor\(request, "write"\)/);
  assert.match(addendums, /validateCanonicalOrigin\(request\)/);
  assert.match(addendums, /readBoundedJson\(request, 64 \* 1024\)/);
  assert.match(addendums, /\.strict\(\)/);
  assert.match(addendums, /addClinicalEncounterAddendum\(auth\.actor, id/);

  // Nenhuma rota registra conteúdo clínico ou detalhe interno no console
  for (const relativePath of Object.values(ROUTES)) {
    const source = read(relativePath);
    assert.doesNotMatch(
      source,
      /console\.(log|error|warn)/,
      `${relativePath} não pode registrar log`
    );
    assert.doesNotMatch(
      source,
      /prisma\./,
      `${relativePath} deve delegar persistência ao domínio clínico`
    );
  }
});

test("erros de domínio viram códigos estáveis sem stack, SQL ou detalhe interno", () => {
  const helper = read(CLINICAL_ROUTE_HELPER);
  const expectedCodes = [
    "FORBIDDEN",
    "NOT_FOUND",
    "PATIENT_NOT_FOUND",
    "STEP_UP_REQUIRED",
    "VERSION_CONFLICT",
    "IMMUTABLE_ENCOUNTER",
    "NOT_FINALIZED",
    "ENCRYPTION_UNAVAILABLE",
    "INTEGRITY_MISMATCH",
    "CONTENT_INVALID",
    "CONTENT_UNKNOWN_FIELD",
    "CONTENT_FIELD_INVALID",
    "CONTENT_EMPTY",
    "ADDENDUM_INVALID",
  ];
  for (const code of expectedCodes) {
    assert.match(helper, new RegExp(`case "${code}":`), `código ${code} precisa de mapeamento`);
  }
  assert.match(helper, /default:/);
  assert.doesNotMatch(helper, /console\.(log|error|warn)/);
  assert.doesNotMatch(helper, /\.stack\b/);
  assert.doesNotMatch(helper, /String\(error\)/);
  assert.doesNotMatch(helper, /error\.message/);
});

test("escopo clínico continua exclusivo de DOCTOR em política, UI e módulo de navegação", () => {
  const doctor = { userId: "u-doctor", roles: [ROLES.DOCTOR] };
  const titular = { userId: "u-titular", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const admin = { userId: "u-admin", roles: [ROLES.ADMIN] };
  const secretary = { userId: "u-secretary", roles: [ROLES.SECRETARY] };
  const patient = { userId: "u-patient", roles: [ROLES.PATIENT] };

  assert.equal(canAccess(doctor, PERMISSIONS.CLINICAL_READ), true);
  assert.equal(canAccess(doctor, PERMISSIONS.CLINICAL_WRITE), true);
  assert.equal(canAccess(titular, PERMISSIONS.CLINICAL_WRITE), true);
  for (const actor of [admin, secretary, patient]) {
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_READ), false);
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_WRITE), false);
  }

  const records = PANEL_MODULES.find((mod) => mod.id === "records");
  assert.ok(records, "módulo de prontuários deve existir");
  assert.equal(records.implemented, true);
  assert.equal(records.href, "/painel/prontuarios");
  assert.deepEqual(records.roles, [ROLES.DOCTOR]);
  assert.equal(records.mobilePriority, null);

  const recordsUi = read(RECORDS_UI);
  assert.match(recordsUi, /import "server-only";/);
  assert.match(recordsUi, /canAccess\(actor, PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(recordsUi, /canAccess\(actor, PERMISSIONS\.CLINICAL_WRITE\)/);
});

test("UI do prontuário não usa HTML arbitrário nem persiste conteúdo clínico no navegador", () => {
  const editor = read("src/components/clinical/encounter-editor.tsx");
  const listPage = read("src/app/painel/prontuarios/(lista)/page.tsx");
  const detailPage = read("src/app/painel/prontuarios/[id]/page.tsx");

  for (const source of [editor, listPage, detailPage]) {
    assert.doesNotMatch(source, /dangerouslySetInnerHTML/);
  }
  assert.doesNotMatch(editor, /localStorage|sessionStorage/);
  assert.match(editor, /aria-live=/);
  assert.match(editor, /role="alert"/);
  assert.match(editor, /ClinicalStepUpForm/);
});

test("/privacidade publica a seção D8 com base legal de tutela da saúde e controles técnicos", () => {
  const privacyPage = read("src/app/privacidade/page.tsx");
  assert.match(privacyPage, /Art\. 11,\s*II/);
  assert.match(privacyPage, /tutela da saúde/i);
  assert.match(privacyPage, /AES-256-GCM/);
  assert.match(privacyPage, /SHA-256/);
  assert.match(privacyPage, /20 anos/);
  assert.match(privacyPage, /CFM nº 1\.821\/2007/);
  assert.doesNotMatch(privacyPage, /Sem prontuário eletrônico neste marco/i);
});
