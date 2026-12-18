import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildClinicalEnvelopeAad,
  decryptClinicalText,
  encryptClinicalText,
  readClinicalEncryptionKey,
  sha256Hex,
} from "../src/modules/clinical/crypto.mjs";
import {
  CLINICAL_ENCOUNTER_FIELD_ORDER,
  canonicalizeClinicalEncounterContent,
  normalizeClinicalAddendumText,
  parseClinicalEncounterCanonicalContent,
} from "../src/modules/clinical/encounter-content.mjs";
import {
  CLINICAL_STEP_UP_WINDOW_MS,
  isClinicalStepUpFresh,
} from "../src/modules/clinical/step-up.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

test("Gate G4-A: sessão fresca vale por 15 minutos e nunca aceita data futura ou ausente", () => {
  const now = new Date("2026-12-17T15:00:00.000Z");
  assert.equal(CLINICAL_STEP_UP_WINDOW_MS, 15 * 60 * 1000);

  assert.equal(isClinicalStepUpFresh(null, now), false);
  assert.equal(isClinicalStepUpFresh(undefined, now), false);
  assert.equal(isClinicalStepUpFresh("data-inválida", now), false);
  assert.equal(
    isClinicalStepUpFresh(new Date(now.getTime() - 60_000), now),
    true,
    "step-up de 1 minuto atrás é aceito"
  );
  assert.equal(
    isClinicalStepUpFresh(new Date(now.getTime() - CLINICAL_STEP_UP_WINDOW_MS), now),
    true,
    "limite exato da janela é aceito"
  );
  assert.equal(
    isClinicalStepUpFresh(new Date(now.getTime() - CLINICAL_STEP_UP_WINDOW_MS - 1000), now),
    false,
    "step-up vencido exige nova reautenticação"
  );
  assert.equal(
    isClinicalStepUpFresh(new Date(now.getTime() + 60_000), now),
    false,
    "marcação no futuro (clock skew) é rejeitada"
  );
});

test("conteúdo do encontro: canonização em ordem fixa, sem campo desconhecido e com limites", () => {
  const first = canonicalizeClinicalEncounterContent({
    conduta: "Plano terapêutico inicial.",
    anamnese: "Queixa principal e história.",
    exameEstadoMental: "Apresentação e afeto.",
    hipotesesDiagnosticas: "Hipótese principal em investigação.",
  });
  const second = canonicalizeClinicalEncounterContent({
    anamnese: "Queixa principal e história.",
    conduta: "Plano terapêutico inicial.",
    hipotesesDiagnosticas: "Hipótese principal em investigação.",
    exameEstadoMental: "Apresentação e afeto.",
  });

  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.equal(first.canonical, second.canonical, "ordem de entrada não altera o hash canônico");
  assert.equal(JSON.stringify(Object.keys(JSON.parse(first.canonical))), JSON.stringify([...CLINICAL_ENCOUNTER_FIELD_ORDER]));
  assert.deepEqual(parseClinicalEncounterCanonicalContent(first.canonical), first.normalized);
  assert.equal(parseClinicalEncounterCanonicalContent("não-json"), null);

  assert.deepEqual(canonicalizeClinicalEncounterContent(undefined), {
    ok: false,
    code: "CONTENT_INVALID",
  });
  assert.deepEqual(
    canonicalizeClinicalEncounterContent({ anamnese: "x", diagnosticoLivre: "y" }),
    { ok: false, code: "CONTENT_UNKNOWN_FIELD" }
  );
  assert.deepEqual(
    canonicalizeClinicalEncounterContent({ anamnese: 123 }),
    { ok: false, code: "CONTENT_FIELD_INVALID" }
  );
  assert.deepEqual(
    canonicalizeClinicalEncounterContent({ anamnese: "   " }),
    { ok: false, code: "CONTENT_EMPTY" }
  );
  assert.deepEqual(
    canonicalizeClinicalEncounterContent({ conduta: "x".repeat(8001) }),
    { ok: false, code: "CONTENT_FIELD_INVALID" }
  );

  assert.equal(normalizeClinicalAddendumText("  retificação   objetiva  "), "retificação   objetiva");
  assert.equal(normalizeClinicalAddendumText(""), null);
  assert.equal(normalizeClinicalAddendumText("x".repeat(8001)), null);
  assert.equal(normalizeClinicalAddendumText(42), null);
});

test("prontuário: envelope cifrado com AAD do encontro, chave do ambiente e hash verificável", () => {
  const keyRing = readClinicalEncryptionKey({
    CLINICAL_ENCRYPTION_KEY: Buffer.alloc(32, 5).toString("base64"),
    CLINICAL_ENCRYPTION_KEY_VERSION: "4",
  });
  assert.ok(keyRing);
  assert.equal(keyRing.keyVersion, 4);

  assert.equal(readClinicalEncryptionKey({}), null);
  assert.equal(
    readClinicalEncryptionKey({ CLINICAL_ENCRYPTION_KEY: Buffer.alloc(16, 5).toString("base64") }),
    null
  );

  const canonical = canonicalizeClinicalEncounterContent({
    anamnese: "História clínica longitudinal resumida.",
  });
  assert.equal(canonical.ok, true);

  const aad = buildClinicalEnvelopeAad({
    resourceType: "ClinicalEncounter",
    resourceId: "encounter-1",
    field: "narrative",
  });
  const envelope = encryptClinicalText(canonical.canonical, {
    key: keyRing.key,
    keyVersion: keyRing.keyVersion,
    aad,
  });

  const decrypted = decryptClinicalText(envelope, { key: keyRing.key, aad });
  assert.equal(decrypted, canonical.canonical);
  assert.equal(sha256Hex(decrypted), sha256Hex(canonical.canonical));

  assert.throws(
    () =>
      decryptClinicalText(envelope, {
        key: keyRing.key,
        aad: buildClinicalEnvelopeAad({
          resourceType: "ClinicalEncounter",
          resourceId: "encounter-2",
          field: "narrative",
        }),
      }),
    /CLINICAL_DECRYPT_FAILED/
  );
});

test("contratos do PEP: DOCTOR exclusivo, step-up, imutabilidade e auditoria sem texto clínico", () => {
  const store = read("src/modules/clinical/encounters-store.ts");
  const stepUpRoute = read("src/app/api/clinical/step-up/route.ts");
  const schema = read("prisma/schema.prisma");
  const migration = read("prisma/migrations/20261217200000_add_clinical_encounters/migration.sql");

  // Autorização exclusiva do médico e médico derivado da sessão
  assert.match(store, /canAccess\(actor, PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(store, /canAccess\(actor, PERMISSIONS\.CLINICAL_WRITE\)/);
  assert.match(store, /where: \{ userId: actor\.userId \}/);

  // Nenhuma identidade de paciente/médico como autoridade do cliente
  assert.doesNotMatch(store, /input\.(doctorId|patientUserId)/);
  assert.match(store, /where: \{ id: cleanId, doctorId \}/);

  // Reforço de autenticação (G4-A) em todas as operações sensíveis
  assert.match(store, /hasFreshClinicalStepUp\(actor\)/);
  assert.match(store, /code: "STEP_UP_REQUIRED"/);
  assert.match(store, /session\??\.clinicalStepUpAt/);
  assert.match(store, /isClinicalStepUpFresh\(/);
  assert.match(stepUpRoute, /verifyPassword\(/);
  assert.match(stepUpRoute, /validateCanonicalOrigin\(request\)/);
  assert.match(stepUpRoute, /consumeApiRateLimit\(/);
  assert.match(stepUpRoute, /where: \{ id: actor\.sessionId, userId: actor\.userId \}/);
  assert.match(stepUpRoute, /CLINICAL_STEP_UP_GRANTED/);
  assert.match(stepUpRoute, /CLINICAL_STEP_UP_REJECTED/);

  // Imutabilidade: FINALIZED nunca é editado e não existe exclusão de prontuário
  assert.match(store, /IMMUTABLE_ENCOUNTER/);
  assert.match(store, /where: \{ id: cleanId, doctorId, version: input\.version, status: "IN_PROGRESS" \}/);
  assert.doesNotMatch(store, /clinicalEncounter\.delete|deleteMany\(\s*\{\s*where:\s*\{\s*id: cleanId/);

  // Integridade: cifra com AAD e confere SHA-256 na abertura
  assert.match(store, /encryptClinicalText\(/);
  assert.match(store, /decryptClinicalText\(/);
  assert.match(store, /INTEGRITY_MISMATCH/);
  assert.match(store, /sha256Hex\(canonical\) !== row\.contentSha256/);

  // Auditoria mínima e sem conteúdo clínico
  for (const action of [
    "CLINICAL_ENCOUNTER_CREATED",
    "CLINICAL_ENCOUNTER_UPDATED",
    "CLINICAL_ENCOUNTER_FINALIZED",
    "CLINICAL_ENCOUNTER_ADDENDUM_ADDED",
    "CLINICAL_ENCOUNTER_OPENED",
  ]) {
    assert.match(store, new RegExp(action));
  }
  assert.doesNotMatch(store, /console\.(log|error|warn)/);
  assert.doesNotMatch(store, /content:\s*(input\.content|canonical|text)\b/);
  assert.doesNotMatch(stepUpRoute, /console\.(log|error|warn)/);

  // Schema e migration: aditivo, com checks de integridade
  assert.match(schema, /clinicalStepUpAt DateTime\?/);
  assert.match(schema, /model PatientClinicalSummary \{/);
  assert.match(schema, /model ClinicalEncounter \{/);
  assert.match(schema, /model ClinicalEncounterAddendum \{/);
  assert.match(migration, /ALTER TABLE "Session" ADD COLUMN "clinicalStepUpAt" TIMESTAMPTZ\(6\)/);
  assert.match(migration, /ClinicalEncounter_finalized_integrity_chk/);
  assert.match(migration, /CHECK \("status" <> 'FINALIZED' OR \("finalizedAt" IS NOT NULL AND "contentSha256" IS NOT NULL\)\)/);
  assert.match(migration, /ClinicalEncounterAddendum_sha256_format_chk/);
  assert.doesNotMatch(migration, /DROP |TRUNCATE|DELETE FROM|ALTER COLUMN .* NOT NULL/i);
});

test("Fase 6A expõe a UI do prontuário apenas para DOCTOR, com reforço de autenticação e D8 publicada em /privacidade", () => {
  const privacyPage = read("src/app/privacidade/page.tsx");
  const listPage = read("src/app/painel/prontuarios/(lista)/page.tsx");
  const detailPage = read("src/app/painel/prontuarios/[id]/page.tsx");
  const stepUpForm = read("src/components/clinical/clinical-step-up-form.tsx");
  const editor = read("src/components/clinical/encounter-editor.tsx");
  const drawer = read("src/components/scheduling/staff-appointment-drawer.tsx");

  // Páginas protegidas no servidor por clinical.read (exclusivo de DOCTOR)
  assert.match(listPage, /requirePermissionPage\(PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(detailPage, /requirePermissionPage\(PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(detailPage, /openClinicalEncounter\(actor, id\)/);
  assert.match(detailPage, /STEP_UP_REQUIRED/);

  // Fluxo de UI consome apenas as rotas do PEP e pede reautenticação (G4-A)
  assert.match(stepUpForm, /\/api\/clinical\/step-up/);
  assert.match(editor, /\/api\/clinical\/encounters\/\$\{initial\.id\}/);
  assert.match(editor, /\/finalize`/);
  assert.match(editor, /\/addendums`/);
  assert.match(editor, /STEP_UP_REQUIRED/);

  // Loading escopado nunca acima do editor [id] (preserva o 404 real de notFound)
  assert.equal(
    fs.existsSync(path.join(ROOT, "src/app/painel/prontuarios/(lista)/loading.tsx")),
    true
  );
  assert.equal(fs.existsSync(path.join(ROOT, "src/app/painel/prontuarios/loading.tsx")), false);
  assert.equal(
    fs.existsSync(path.join(ROOT, "src/app/painel/prontuarios/[id]/loading.tsx")),
    false
  );

  // Atalho contextual na agenda só é renderizado quando o ator é médico
  assert.match(drawer, /canOpenClinicalRecord/);
  assert.match(drawer, /\/painel\/prontuarios\?paciente=/);

  // D8 publicada em /privacidade quando a Fase 6A passa a existir no código
  assert.match(privacyPage, /Art\. 11,\s*II/i);
  assert.match(privacyPage, /tutela da saúde/i);
  assert.doesNotMatch(privacyPage, /Sem prontuário eletrônico neste marco/i);
});

test("prontuário pode ser vinculado à consulta da agenda com reaproveitamento idempotente", () => {
  const store = read("src/modules/clinical/encounters-store.ts");
  const route = read("src/app/api/clinical/encounters/route.ts");
  const helper = read("src/server/http/clinical-route.ts");
  const drawer = read("src/components/scheduling/staff-appointment-drawer.tsx");
  const page = read("src/app/painel/prontuarios/(lista)/page.tsx");
  const button = read("src/components/clinical/new-encounter-button.tsx");
  const recordsUi = read("src/modules/clinical/records-ui.ts");

  // Domínio: consulta validada contra paciente e médico da sessão; um prontuário por consulta
  assert.match(store, /input: \{ patientId: string; appointmentId\?: string \| null \}/);
  assert.match(store, /where: \{ id: appointmentId, patientId: patient\.id, doctorId \}/);
  assert.match(store, /where: \{ appointmentId: appointment\.id \}/);
  assert.match(store, /reused: true/);
  assert.match(store, /APPOINTMENT_NOT_FOUND/);
  assert.match(store, /APPOINTMENT_CONFLICT/);
  assert.match(store, /appointmentId: row\.appointmentId/);
  assert.doesNotMatch(store, /console\.(log|error|warn)/);

  // Rota: appointmentId opcional e estrito, sem autoridade de paciente vinda do corpo
  assert.match(route, /appointmentId: z\.string\(\)\.uuid\(\)\.optional\(\)/);
  assert.match(route, /appointmentId: parsed\.data\.appointmentId \?\? null/);
  assert.match(route, /reused \? 200 : 201/);
  assert.match(helper, /case "APPOINTMENT_NOT_FOUND":/);
  assert.match(helper, /case "APPOINTMENT_CONFLICT":/);

  // Atalho da agenda e UI da lista apontam para a consulta selecionada
  assert.match(recordsUi, /export async function getClinicalAppointmentOption/);
  assert.match(
    recordsUi,
    /where: \{\s*id: cleanAppointmentId,\s*patientId: cleanPatientId,\s*doctorId: doctor\.id,\s*\}/
  );
  assert.match(drawer, /&consulta=\$\{encodeURIComponent\(appointment\.id\)\}/);
  assert.match(page, /getClinicalAppointmentOption\(actor, \{/);
  assert.match(page, /linkedEncounter/);
  assert.match(page, /consulta\?: string/);
  assert.match(button, /appointmentId\?: string \| null/);
  assert.match(button, /payload\.appointmentId = appointmentId/);
  assert.match(button, /res\.status === 201 \|\| res\.status === 200/);
});
