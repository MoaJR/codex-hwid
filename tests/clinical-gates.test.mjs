import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PERMISSIONS } from "../src/modules/access/policy.mjs";
import { PANEL_MODULES } from "../src/modules/account/panel-access.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

function exists(relativePath) {
  return fs.existsSync(path.join(ROOT, relativePath));
}

/**
 * Modelos e superfícies clínicas planejadas em docs/ROADMAP_CLINICAL.md §3.
 * Enquanto qualquer Gate G1–G4 estiver aberto, nada disso pode existir no código.
 */
const PLANNED_CLINICAL_MODELS = [
  "PatientClinicalSummary",
  "ClinicalEncounter",
  "ClinicalEncounterAddendum",
  "ClinicalDocument",
  "PrescriptionItem",
  "PrivateDocument",
  "TelehealthConsent",
  "TelehealthSession",
  "ClinicalScaleAssignment",
  "ClinicalScaleResponse",
  "BillingReceipt",
];

const FORBIDDEN_CLINICAL_ROUTES = [
  "src/app/painel/prontuarios",
  "src/app/painel/documentos",
  "src/app/api/painel/prontuarios",
  "src/app/api/clinical",
  "src/app/api/prontuario",
];

function readGateStatuses() {
  const roadmap = read("docs/ROADMAP_CLINICAL.md");
  const sectionStart = roadmap.indexOf("### 2.1");
  assert.notEqual(
    sectionStart,
    -1,
    "Quadro de status dos gates (### 2.1) ausente em docs/ROADMAP_CLINICAL.md"
  );
  const section = roadmap.slice(sectionStart);
  const statuses = {};
  for (const line of section.split("\n")) {
    const match = /^\|\s*\*\*G(\d)\*\*\s*\|\s*([^|]+?)\s*\|/.exec(line);
    if (match) {
      statuses[`G${match[1]}`] = match[2].replace(/\*/g, "").trim();
    }
  }
  return statuses;
}

function openGateCodes() {
  return Object.entries(readGateStatuses())
    .filter(([, status]) => /aberto/i.test(status))
    .map(([code]) => code)
    .sort();
}

test("quadro de status documenta os quatro gates clínicos com status declarado", () => {
  const statuses = readGateStatuses();
  assert.deepEqual(Object.keys(statuses).sort(), ["G1", "G2", "G3", "G4"]);
  for (const [code, status] of Object.entries(statuses)) {
    assert.ok(status.length > 0, `${code} sem status declarado`);
  }
});

test("enquanto os gates clínicos estiverem abertos, nenhum escopo de saúde entra no código", () => {
  const open = openGateCodes();
  if (open.length === 0) {
    // Gates fechados e registrados: a guarda deixa de bloquear a Onda 1.
    return;
  }

  const permissionNames = [...Object.keys(PERMISSIONS), ...Object.values(PERMISSIONS)];
  const clinicalPermission = permissionNames.find((name) =>
    /clinical|prescription|prontuario|telemedicina/i.test(String(name))
  );
  assert.equal(
    clinicalPermission,
    undefined,
    `Gate(s) ${open.join(", ")} aberto(s): permissão clínica "${clinicalPermission}" não pode existir`
  );

  const schema = read("prisma/schema.prisma");
  const models = Array.from(schema.matchAll(/^model\s+(\w+)\s*\{/gm)).map((m) => m[1]);
  const clinicalModels = models.filter((model) => PLANNED_CLINICAL_MODELS.includes(model));
  assert.deepEqual(
    clinicalModels,
    [],
    `Gate(s) ${open.join(", ")} aberto(s): modelo(s) clínico(s) não podem existir (${clinicalModels.join(", ")})`
  );

  const clinicalModules = PANEL_MODULES.filter(
    (mod) =>
      mod?.implemented === true &&
      /prontuario|clinical|prescription|telemedicina|documentos/i.test(
        `${mod.id} ${mod.href ?? ""}`
      )
  );
  assert.deepEqual(
    clinicalModules,
    [],
    `Gate(s) ${open.join(", ")} aberto(s): módulo clínico implementado não pode ser exposto no painel`
  );

  for (const routePath of FORBIDDEN_CLINICAL_ROUTES) {
    assert.equal(
      exists(routePath),
      false,
      `Gate(s) ${open.join(", ")} aberto(s): rota clínica "${routePath}" não pode existir`
    );
  }

  const privacyPage = read("src/app/privacidade/page.tsx");
  assert.match(
    privacyPage,
    /Sem prontuário eletrônico neste marco/i,
    "Página pública /privacidade deve continuar declarando ausência de prontuário enquanto os gates estiverem abertos"
  );
});

test("dossiê dos gates mantém o formulário de decisão preenchido, sem placeholders", () => {
  assert.equal(exists("docs/GATES_G1_G4.md"), true, "docs/GATES_G1_G4.md deve existir");
  const dossier = read("docs/GATES_G1_G4.md");

  for (const token of ["G1", "G2", "G3", "G4", "D1", "D7", "Art. 11", "AES-256-GCM"]) {
    assert.ok(dossier.includes(token), `Dossiê deve referenciar ${token}`);
  }

  assert.match(dossier, /rascunho/i, "O histórico dos textos aprovados deve permanecer referenciado");

  const formSection = dossier.slice(dossier.indexOf("## 6. Formulário de decisão"));
  assert.ok(formSection.length > 0, "Formulário de decisão ausente no dossiê");
  const decisionRows = formSection
    .split("\n")
    .filter((line) => /^\|\s*\d+\s*\|/.test(line))
    .map((line) => line.split("|").map((cell) => cell.trim()));
  assert.ok(decisionRows.length >= 5, "Formulário deve listar D7, D1, G2, G3 e G4");
  for (const cells of decisionRows) {
    // Formato: ["", "#", "Decisão", "Escolha", "Data", "Evidência", ""]
    const [, , decision, choice, date, evidence] = cells;
    assert.notEqual(choice, "—", `Decisão "${decision}" precisa de escolha registrada`);
    assert.notEqual(date, "—", `Decisão "${decision}" precisa de data registrada`);
    assert.notEqual(evidence, "—", `Decisão "${decision}" precisa de evidência registrada`);
  }

  if (openGateCodes().length === 0) {
    // Gates liberados: as aprovações precisam estar refletidas na política de privacidade.
    const privacyDoc = read("docs/PRIVACY.md");
    assert.match(
      privacyDoc,
      /\|\s*D7\s*\|[^\n]*aprovada em 17\/12\/2026/,
      "D7 aprovada deve constar na tabela de decisões de docs/PRIVACY.md"
    );
    assert.match(
      privacyDoc,
      /\|\s*D8\s*\|[^\n]*aprovada em 17\/12\/2026/,
      "D8 aprovada deve constar na tabela de decisões de docs/PRIVACY.md"
    );
  }
});

test("D7 fica sem aprovação enquanto o Gate G1 estiver aberto e aprovada quando o gate estiver fechado", () => {
  const privacyDoc = read("docs/PRIVACY.md");
  if (openGateCodes().includes("G1")) {
    assert.match(privacyDoc, /D7[\s\S]*sem aprovação|pendente de aprovação/i);
    return;
  }
  assert.match(privacyDoc, /\|\s*D7\s*\|[^\n]*aprovada em 17\/12\/2026/);
  assert.doesNotMatch(
    privacyDoc,
    /\|\s*D7\s*\|[^\n]*pendente/i,
    "D7 não pode voltar a constar como pendente depois de aprovada"
  );
});

test("/privacidade só anuncia dados de saúde quando a Fase 6A existir no código", () => {
  const privacyPage = read("src/app/privacidade/page.tsx");
  const clinicalModuleImplemented = PANEL_MODULES.some(
    (mod) =>
      mod?.implemented === true && /prontuario/i.test(`${mod.id} ${mod.href ?? ""}`)
  );

  if (clinicalModuleImplemented) {
    assert.match(
      privacyPage,
      /Art\. 11,\s*II/i,
      "Com a Fase 6A implementada, /privacidade deve publicar o aditivo aprovado (D8)"
    );
    assert.match(privacyPage, /tutela da saúde/i);
    assert.doesNotMatch(
      privacyPage,
      /Sem prontuário eletrônico neste marco/i,
      "A página não pode declarar ausência de prontuário depois que o módulo existe"
    );
    return;
  }

  assert.match(
    privacyPage,
    /Sem prontuário eletrônico neste marco/i,
    "Sem a Fase 6A no código, /privacidade precisa continuar declarando ausência de prontuário"
  );
});
