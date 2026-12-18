import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROLES } from "../src/modules/access/policy.mjs";
import {
  PANEL_MODULES,
  mobileNavigationForRoles,
  modulesForRoles,
} from "../src/modules/account/panel-access.mjs";
import {
  applyPatientDirectoryQuery,
  matchesPatientDirectoryFilter,
  matchesPatientQuery,
  normalizeDirectoryFilter,
  normalizeDirectorySort,
  normalizePatientQuery,
  sortPatientDirectory,
  summarizePatientDirectory,
} from "../src/modules/patients/directory-filters.mjs";

const ROOT = process.cwd();
const read = (relativePath) => fs.readFileSync(path.join(ROOT, relativePath), "utf8");

const NOW = Date.parse("2026-12-18T12:00:00.000Z");

function makePatient(overrides = {}) {
  return {
    id: overrides.id ?? "p-1",
    name: overrides.name ?? "Paciente Fictício",
    email: overrides.email ?? "paciente@example.test",
    createdAt: overrides.createdAt ?? "2026-12-10T12:00:00.000Z",
    nextAppointment: overrides.nextAppointment ?? null,
    pendingRequestCount: overrides.pendingRequestCount ?? 0,
  };
}

test("filtros puros do diretório: normalização, busca sem acento, filtros e ordenação estável", () => {
  assert.equal(normalizeDirectoryFilter("upcoming"), "upcoming");
  assert.equal(normalizeDirectoryFilter("inexistente"), "all");
  assert.equal(normalizeDirectorySort("next"), "next");
  assert.equal(normalizeDirectorySort("qualquer"), "name");
  assert.equal(normalizePatientQuery("  João\u0000 Silva  "), "João Silva");
  assert.equal(normalizePatientQuery("x".repeat(120)).length, 80);

  const ana = makePatient({
    id: "p-1",
    name: "Ana Ávila",
    email: "ana@example.test",
    nextAppointment: { startsAt: "2026-12-20T13:00:00.000Z" },
  });
  const bruno = makePatient({
    id: "p-2",
    name: "Bruno Costa",
    email: "bruno@example.test",
    pendingRequestCount: 1,
    createdAt: "2026-10-01T12:00:00.000Z",
  });
  const carla = makePatient({
    id: "p-3",
    name: "Carla Dias",
    email: "carla@example.test",
    nextAppointment: { startsAt: "2026-12-19T13:00:00.000Z" },
    createdAt: "2026-12-17T12:00:00.000Z",
  });

  assert.equal(matchesPatientQuery(ana, "avila"), true, "busca ignora acentos e caixa");
  assert.equal(matchesPatientQuery(ana, "ANA@EXAMPLE"), true);
  assert.equal(matchesPatientQuery(ana, "bruno"), false);
  assert.equal(matchesPatientQuery(ana, ""), true);

  assert.equal(matchesPatientDirectoryFilter(ana, "upcoming"), true);
  assert.equal(matchesPatientDirectoryFilter(bruno, "upcoming"), false);
  assert.equal(matchesPatientDirectoryFilter(bruno, "no-upcoming"), true);
  assert.equal(matchesPatientDirectoryFilter(bruno, "pending"), true);
  assert.equal(matchesPatientDirectoryFilter(ana, "pending"), false);

  const list = [carla, bruno, ana];
  assert.deepEqual(
    sortPatientDirectory(list, "name").map((p) => p.name),
    ["Ana Ávila", "Bruno Costa", "Carla Dias"]
  );
  assert.deepEqual(
    sortPatientDirectory(list, "next").map((p) => p.name),
    ["Carla Dias", "Ana Ávila", "Bruno Costa"]
  );
  assert.deepEqual(
    sortPatientDirectory(list, "created").map((p) => p.name),
    ["Carla Dias", "Ana Ávila", "Bruno Costa"]
  );

  assert.deepEqual(
    applyPatientDirectoryQuery(list, { filter: "upcoming", sort: "next" }).map((p) => p.id),
    ["p-3", "p-1"]
  );
  assert.deepEqual(
    applyPatientDirectoryQuery(list, { query: "bruno" }).map((p) => p.id),
    ["p-2"]
  );

  const summary = summarizePatientDirectory(list, NOW);
  assert.deepEqual(summary, {
    total: 3,
    withUpcoming: 2,
    withoutUpcoming: 1,
    withPendingRequest: 1,
    newLast30Days: 2,
  });
});

test("módulo Pacientes é operacional (DOCTOR + SECRETARY) e entra na navegação sem expor prontuários", () => {
  const patientsModule = PANEL_MODULES.find((mod) => mod.id === "patients");
  assert.ok(patientsModule && patientsModule.implemented === true);
  assert.equal(patientsModule.href, "/painel/pacientes");
  assert.equal(patientsModule.group, "Atendimento");
  assert.equal(patientsModule.icon, "patients");
  assert.equal(patientsModule.mobilePriority, 3);
  assert.deepEqual(patientsModule.roles, [ROLES.DOCTOR, ROLES.SECRETARY]);

  assert.equal(modulesForRoles([ROLES.DOCTOR, ROLES.ADMIN]).some((m) => m.id === "patients"), true);
  assert.equal(modulesForRoles([ROLES.SECRETARY]).some((m) => m.id === "patients"), true);
  assert.equal(modulesForRoles([ROLES.ADMIN]).some((m) => m.id === "patients"), false);
  assert.equal(modulesForRoles([ROLES.PATIENT]).some((m) => m.id === "patients"), false);

  const secretaryMobile = mobileNavigationForRoles([ROLES.SECRETARY]);
  assert.deepEqual(
    secretaryMobile.items.map((m) => m.id),
    ["overview", "schedule", "patients"]
  );
  assert.equal(secretaryMobile.items.some((m) => m.id === "records"), false);
});

test("página e guarda do diretório: somente equipe operacional, sem dado clínico no HTML inicial", () => {
  const guards = read("src/server/auth/guards.ts");
  assert.match(guards, /export async function requirePatientDirectoryPage/);
  assert.match(guards, /APPOINTMENT_WRITE, \{ doctorUserId: actor\.userId \}/);
  assert.match(guards, /APPOINTMENT_WRITE, \{ clinicOperation: true \}/);

  const page = read("src/app/painel/pacientes/page.tsx");
  assert.match(page, /requirePatientDirectoryPage\(\)/);
  assert.match(page, /listPatientDirectory\(actor/);
  assert.match(page, /canReadClinical = actor\.roles\.includes\(ROLES\.DOCTOR\)/);
  assert.match(page, /<PatientDirectoryWorkspace/);
  assert.match(page, /normalizeDirectoryFilter/);
  assert.match(page, /normalizeDirectorySort/);
  assert.match(page, /normalizePatientQuery/);
  assert.match(page, /UUID_PATTERN\.test\(rawPatientId\)/);
  assert.equal(/contentCiphertext|encrypted|clinicalEncounter|issuedDocuments/.test(page), false);
  assert.equal(/dangerouslySetInnerHTML/.test(page), false);
  assert.match(read("src/app/painel/pacientes/loading.tsx"), /PanelLoadingSkeleton/);
});


test("store do diretório: server-only, autorização de agenda, allowlist e nenhuma operação clínica", () => {
  const store = read("src/modules/patients/patient-directory-store.ts");
  assert.match(store, /import "server-only";/);
  assert.match(store, /PERMISSIONS\.APPOINTMENT_WRITE/);
  assert.match(store, /doctorUserId: actor\.userId/);
  assert.match(store, /clinicOperation: true/);
  assert.match(store, /orderBy: \{ user: \{ name: "asc" \} \}/);
  assert.match(store, /take: PATIENT_LIMIT/);
  assert.match(store, /status: "PENDING", expiresAt: \{ gt: now \}/);
  assert.match(store, /export async function listPatientDirectory/);
  assert.match(store, /export async function getPatientDetail/);
  assert.match(store, /export async function searchPatientsForPalette/);
  assert.equal(
    /clinicalEncounter|issuedClinicalDocument|privateDocument|supportContact/.test(store),
    false
  );
  assert.equal(/contentCiphertext|decryptClinicalText|recordAuditEvent/.test(store), false);
  assert.equal(/console\.(log|error|warn)/.test(store), false);
});

test("rotas do diretório: sessão, permissão, rate limit próprio, no-store e detalhe por id", () => {
  const listRoute = read("src/app/api/medico/patients/route.ts");
  assert.match(listRoute, /export async function GET/);
  assert.match(listRoute, /export async function POST/);
  assert.match(listRoute, /getVerifiedActor\(request\.headers\)/);
  assert.match(listRoute, /APPOINTMENT_WRITE, \{ doctorUserId: actor\.userId \}/);
  assert.match(listRoute, /APPOINTMENT_WRITE, \{ clinicOperation: true \}/);
  assert.match(listRoute, /"scheduling:patient-search"/);
  assert.match(listRoute, /searchPatientsForPalette\(actor, rawQuery\)/);
  assert.match(listRoute, /"Cache-Control": "no-store"/);

  const detailRoute = read("src/app/api/medico/patients/[id]/route.ts");
  assert.match(detailRoute, /export const dynamic = "force-dynamic"/);
  assert.match(detailRoute, /getVerifiedActor\(request\.headers\)/);
  assert.match(detailRoute, /APPOINTMENT_WRITE, \{ doctorUserId: actor\.userId \}/);
  assert.match(detailRoute, /"scheduling:patient-detail"/);
  assert.match(detailRoute, /getPatientDetail\(actor, id\)/);
  assert.match(detailRoute, /"Cache-Control": "no-store"/);
  assert.match(detailRoute, /status: 404/);
  assert.match(detailRoute, /status: 403/);
  assert.equal(/validateCanonicalOrigin/.test(detailRoute), false, "GET não muta estado");
  assert.equal(/contentCiphertext|decryptClinicalText/.test(detailRoute), false);
});

test("UI do diretório: tabela com filtros, ficha sob demanda, cadastro e agendamento com idempotência", () => {
  const workspace = read("src/components/patients/patient-directory-workspace.tsx");
  assert.match(workspace, /<DataTable/);
  assert.match(workspace, /chipFilters=/);
  assert.match(workspace, /onSearchChange=\{setQuery\}/);
  assert.match(workspace, /<PatientDetailDrawer/);
  assert.match(workspace, /<NewPatientDialog/);
  assert.match(workspace, /<NewAppointmentDialog/);
  assert.match(workspace, /"Idempotency-Key": crypto\.randomUUID\(\)/);
  assert.match(workspace, /fetch\("\/api\/medico\/agenda"/);
  assert.match(workspace, /fetch\("\/api\/medico\/appointments"/);
  assert.match(workspace, /canReadClinical/);
  assert.equal(/dangerouslySetInnerHTML/.test(workspace), false);

  const drawer = read("src/components/patients/patient-detail-drawer.tsx");
  assert.match(drawer, /fetch\(`\/api\/medico\/patients\/\$\{encodeURIComponent\(patientId\)\}`/);
  assert.match(drawer, /if \(!open \|\| !patientId \|\| !canReadClinical\)/);
  assert.match(drawer, /\/api\/clinical\/encounters\?patientId=/);
  assert.match(drawer, /\/painel\/prontuarios\?paciente=/);
  assert.match(drawer, /\/painel\/documentos-emitidos\?paciente=/);
  assert.equal(/contentCiphertext|dangerouslySetInnerHTML/.test(drawer), false);

  const picker = read("src/components/patients/patient-picker.tsx");
  assert.match(picker, /role="combobox"/);
  assert.match(picker, /role="listbox"/);
  assert.match(picker, /type="hidden" name=\{name\} value=\{selected\}/);
  assert.equal(/dangerouslySetInnerHTML/.test(picker), false);

  const prontuarios = read("src/app/painel/prontuarios/(lista)/page.tsx");
  assert.match(prontuarios, /<PatientPicker/);
  assert.equal(/<select[\s\S]{0,200}name="paciente"/.test(prontuarios), false);

  const issued = read("src/app/painel/documentos-emitidos/page.tsx");
  assert.match(issued, /<PatientPicker/);
});

