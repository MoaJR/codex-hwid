import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canAccess, PERMISSIONS, ROLES } from "../src/modules/access/policy.mjs";
import {
  buildClinicalEnvelopeAad,
  decryptClinicalText,
  encryptClinicalText,
  readClinicalEncryptionKey,
} from "../src/modules/clinical/crypto.mjs";
import {
  CLINICAL_SUMMARY_FIELD_LIMITS,
  CLINICAL_SUMMARY_FIELD_ORDER,
  canonicalizeClinicalSummaryContent,
  parseClinicalSummaryCanonicalContent,
} from "../src/modules/clinical/summary-content.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const STORE = "src/modules/clinical/summary-store.ts";
const ROUTE = "src/app/api/clinical/patients/[patientId]/summary/route.ts";
const COMPONENT = "src/components/clinical/patient-clinical-summary.tsx";
const LIST_PAGE = "src/app/painel/prontuarios/(lista)/page.tsx";
const ROUTE_HELPER = "src/server/http/clinical-route.ts";

test("resumo clínico: quatro campos fixos, canonização determinística e sem campo desconhecido", () => {
  assert.deepEqual([...CLINICAL_SUMMARY_FIELD_ORDER], [
    "alergias",
    "comorbidades",
    "medicacoesContinuas",
    "alertasClinicos",
  ]);
  assert.equal(Object.keys(CLINICAL_SUMMARY_FIELD_LIMITS).length, 4);
  assert.equal("contatosApoio" in CLINICAL_SUMMARY_FIELD_LIMITS, false);

  const first = canonicalizeClinicalSummaryContent({
    alertasClinicos: "Risco fictício de interação.",
    alergias: "Alergia fictícia a dipirona.",
    comorbidades: "Condição clínica fictícia em acompanhamento.",
    medicacoesContinuas: "Medicação fictícia de uso contínuo.",
  });
  const second = canonicalizeClinicalSummaryContent({
    alergias: "Alergia fictícia a dipirona.",
    comorbidades: "Condição clínica fictícia em acompanhamento.",
    medicacoesContinuas: "Medicação fictícia de uso contínuo.",
    alertasClinicos: "Risco fictício de interação.",
  });

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(first.canonical, second.canonical, "ordem de entrada não altera o hash canônico");
  assert.equal(
    JSON.stringify(Object.keys(JSON.parse(first.canonical))),
    JSON.stringify([...CLINICAL_SUMMARY_FIELD_ORDER])
  );
  assert.deepEqual(parseClinicalSummaryCanonicalContent(first.canonical), first.normalized);
  assert.equal(parseClinicalSummaryCanonicalContent("não-json"), null);

  assert.deepEqual(canonicalizeClinicalSummaryContent(undefined), {
    ok: false,
    code: "CONTENT_INVALID",
  });
  assert.deepEqual(
    canonicalizeClinicalSummaryContent({ alergias: "x", contatosApoio: "y" }),
    { ok: false, code: "CONTENT_UNKNOWN_FIELD" }
  );
  assert.deepEqual(canonicalizeClinicalSummaryContent({ alergias: 123 }), {
    ok: false,
    code: "CONTENT_FIELD_INVALID",
  });
  assert.deepEqual(canonicalizeClinicalSummaryContent({ alergias: "   " }), {
    ok: false,
    code: "CONTENT_EMPTY",
  });
  assert.deepEqual(
    canonicalizeClinicalSummaryContent({ alertasClinicos: "x".repeat(1001) }),
    { ok: false, code: "CONTENT_FIELD_INVALID" }
  );
});

test("resumo clínico usa envelope AES-256-GCM vinculado ao próprio registro (AAD)", () => {
  const keyRing = readClinicalEncryptionKey({
    CLINICAL_ENCRYPTION_KEY: Buffer.alloc(32, 9).toString("base64"),
    CLINICAL_ENCRYPTION_KEY_VERSION: "2",
  });
  assert.ok(keyRing);

  const canonical = canonicalizeClinicalSummaryContent({
    alergias: "Alergia fictícia a penicilina.",
  });
  assert.equal(canonical.ok, true);

  const aad = buildClinicalEnvelopeAad({
    resourceType: "PatientClinicalSummary",
    resourceId: "summary-1",
    field: "narrative",
  });
  const envelope = encryptClinicalText(canonical.canonical, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad,
  });

  assert.equal(decryptClinicalText(envelope, { key: keyRing.key, aad }), canonical.canonical);
  assert.throws(
    () =>
      decryptClinicalText(envelope, {
        key: keyRing.key,
        aad: buildClinicalEnvelopeAad({
          resourceType: "PatientClinicalSummary",
          resourceId: "summary-2",
          field: "narrative",
        }),
      }),
    /CLINICAL_DECRYPT_FAILED/
  );
});

test("resumo clínico permanece exclusivo de DOCTOR via clinical.read/clinical.write", () => {
  const titular = { userId: "douglas-id", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const isolatedAdmin = { userId: "admin-only", roles: [ROLES.ADMIN] };
  const secretary = { userId: "sec-1", roles: [ROLES.SECRETARY] };
  const patient = { userId: "patient-1", roles: [ROLES.PATIENT] };

  assert.equal(canAccess(titular, PERMISSIONS.CLINICAL_READ), true);
  assert.equal(canAccess(titular, PERMISSIONS.CLINICAL_WRITE), true);

  for (const actor of [isolatedAdmin, secretary, patient, null]) {
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_READ), false);
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_WRITE), false);
  }
});

test("store do resumo: step-up em leitura e escrita, versão otimista, auditoria sem PII e nenhuma exclusão", () => {
  const store = read(STORE);

  assert.match(store, /^import "server-only";/m);
  assert.match(store, /canAccess\(actor, PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(store, /canAccess\(actor, PERMISSIONS\.CLINICAL_WRITE\)/);
  assert.match(store, /async function hasFreshClinicalStepUp/);
  assert.match(store, /isClinicalStepUpFresh\(session\?\.clinicalStepUpAt \?\? null\)/);

  const stepUpGuards = store.match(
    /if \(!\(await hasFreshClinicalStepUp\(actor\)\)\) return \{ ok: false, code: "STEP_UP_REQUIRED" \};/g
  );
  assert.equal(stepUpGuards?.length ?? 0, 2, "abrir e salvar exigem sessão fresca (Gate G4-A)");

  // Criptografia e integridade
  assert.match(store, /encryptClinicalText\(/);
  assert.match(store, /decryptClinicalText\(/);
  assert.match(store, /resourceType: "PatientClinicalSummary"/);
  assert.match(store, /INTEGRITY_MISMATCH/);
  assert.match(store, /ENCRYPTION_UNAVAILABLE/);

  // Versão otimista: 0 cria, divergência responde VERSION_CONFLICT sem sobrescrever
  assert.match(store, /if \(expectedVersion === 0\) \{/);
  assert.match(store, /if \(existing\) return \{ ok: false, code: "VERSION_CONFLICT" \};/);
  assert.match(store, /where: \{ id: existing\.id, patientId: patient\.id, version: expectedVersion \}/);
  assert.match(store, /version: \{ increment: 1 \}/);

  // Auditoria mínima sem texto clínico e sem exclusão
  for (const action of ["CLINICAL_SUMMARY_OPENED", "CLINICAL_SUMMARY_UPDATED"]) {
    assert.match(store, new RegExp(action));
  }
  assert.doesNotMatch(store, /patientClinicalSummary\.delete|deleteMany\(/);
  assert.doesNotMatch(store, /console\.(log|error|warn)/);
  assert.doesNotMatch(store, /content:\s*(input\.content|canonicalResult|canonical)\b/);
});

test("rota do resumo: sessão, origem canônica, corpo limitado, schema estrito, rate limit e erros estáveis", () => {
  const route = read(ROUTE);
  const helper = read(ROUTE_HELPER);

  assert.match(route, /export const dynamic = "force-dynamic";/);
  assert.match(route, /requireClinicalActor\(request, "read"\)/);
  assert.match(route, /requireClinicalActor\(request, "write"\)/);
  assert.match(route, /validateCanonicalOrigin\(request\)/);
  assert.match(route, /readBoundedJson\(request, MAX_SUMMARY_BODY_BYTES\)/);
  assert.match(route, /z\.string\(\)\.uuid\(\)/);
  assert.match(route, /\.strict\(\)/);
  assert.match(route, /version: z\.number\(\)\.int\(\)\.min\(0\)/);
  assert.match(route, /enforceClinicalRateLimit\(\s*"clinical:patient-summary-read"/);
  assert.match(route, /enforceClinicalRateLimit\(\s*"clinical:patient-summary-write"/);
  assert.match(route, /openPatientClinicalSummary\(auth\.actor, \{ patientId: rawPatientId \}\)/);
  assert.match(route, /savePatientClinicalSummary\(auth\.actor, \{/);
  assert.match(route, /clinicalJson\(\{ ok: true, summary: res\.data \}, 200\)/);
  assert.match(route, /clinicalSummaryErrorResponse\(res\.code\)/);
  assert.doesNotMatch(route, /console\.(log|error|warn)/);
  assert.doesNotMatch(route, /prisma\./);
  assert.doesNotMatch(route, /storageKey/);
  assert.doesNotMatch(route, /parsed\.data\.patientId/);

  assert.match(helper, /export function clinicalSummaryErrorResponse/);
  for (const code of [
    "FORBIDDEN",
    "NOT_FOUND",
    "PATIENT_NOT_FOUND",
    "STEP_UP_REQUIRED",
    "ENCRYPTION_UNAVAILABLE",
    "VERSION_CONFLICT",
    "INTEGRITY_MISMATCH",
    "CONTENT_UNKNOWN_FIELD",
    "CONTENT_FIELD_INVALID",
    "CONTENT_EMPTY",
    "CONTENT_INVALID",
  ]) {
    assert.match(helper, new RegExp(`case "${code}":`), `código ${code} precisa de mapeamento`);
  }
});

test("UI do resumo busca sob demanda, pede step-up e não renderiza identificadores", () => {
  const component = read(COMPONENT);
  const listPage = read(LIST_PAGE);

  assert.match(component, /fetch\(`\/api\/clinical\/patients\/\$\{patientId\}\/summary`/);
  assert.match(component, /method: "PATCH"/);
  assert.match(component, /ClinicalStepUpForm/);
  assert.match(component, /STEP_UP_REQUIRED/);
  assert.match(component, /role="alert"/);
  assert.match(component, /aria-live="polite"/);
  assert.match(component, /aria-busy=/);
  assert.match(component, /America\/Sao_Paulo/);
  assert.match(component, /CLINICAL_SUMMARY_FIELD_LIMITS/);
  assert.doesNotMatch(component, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(component, /localStorage|sessionStorage/);
  assert.doesNotMatch(
    component,
    />\s*\{patientId\}\s*</,
    "o identificador do paciente nunca é renderizado como texto"
  );

  assert.match(listPage, /requirePermissionPage\(PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(listPage, /<PatientClinicalSummary patientId=\{selectedPatient\.id\} \/>/);
});
