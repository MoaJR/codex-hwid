import test from "node:test";
import assert from "node:assert/strict";
import { ROLES } from "../src/modules/access/policy.mjs";
import {
  PANEL_MODULES,
  experienceForRoles,
  mobileNavigationForRoles,
  modulesForRoles,
  navigationForRoles,
  profileForRoles,
  sectionForPath,
} from "../src/modules/account/panel-access.mjs";

test("Dr. Douglas Vaz (DOCTOR + ADMIN) receives unified 8-module Professional Panel without role switcher or duplicates", () => {
  const roles = [ROLES.DOCTOR, ROLES.ADMIN];
  assert.equal(experienceForRoles(roles), "professional");

  const profile = profileForRoles(roles);
  assert.equal(profile?.id, "titular");
  assert.equal(profile?.panelTitle, "Painel profissional");
  assert.equal(profile?.badgeLabel, "Médico e administrador");

  const active = modulesForRoles(roles);
  const activeIds = active.map((m) => m.id);
  assert.equal(new Set(activeIds).size, activeIds.length, "Zero duplicate module IDs");
  assert.deepEqual(activeIds, [
    "overview",
    "schedule",
    "patients",
    "records",
    "issued-documents",
    "content",
    "admin",
    "account",
  ]);
  const patientsModule = active.find((m) => m.id === "patients");
  assert.equal(patientsModule?.href, "/painel/pacientes");
  assert.equal(patientsModule?.title, "Pacientes");
  assert.equal(patientsModule?.group, "Atendimento");
  assert.equal(patientsModule?.icon, "patients");
  assert.equal(patientsModule?.mobilePriority, 3);
  assert.equal(patientsModule?.implemented, true);
  const recordsModule = active.find((m) => m.id === "records");
  assert.equal(recordsModule?.href, "/painel/prontuarios");
  assert.equal(recordsModule?.title, "Prontuários");
  assert.equal(recordsModule?.mobilePriority, null);
  const issuedModule = active.find((m) => m.id === "issued-documents");
  assert.equal(issuedModule?.href, "/painel/documentos-emitidos");
  assert.equal(issuedModule?.title, "Documentos emitidos");
  assert.equal(issuedModule?.group, "Atendimento");
  assert.equal(issuedModule?.icon, "prescription");
  assert.equal(issuedModule?.mobilePriority, null, "Fica no drawer mobile");
  assert.equal(issuedModule?.implemented, true);

  const activeMobile = mobileNavigationForRoles(roles);
  assert.deepEqual(
    activeMobile.items.map((m) => m.id),
    ["overview", "schedule", "patients"]
  );
  assert.equal(activeMobile.hasMore, true);
  assert.equal(activeMobile.items.some((m) => m.id === "admin"), false);
});

test("Patient receives dedicated 5-module Patient Portal isolated from professional modules", () => {
  const roles = [ROLES.PATIENT];
  assert.equal(experienceForRoles(roles), "patient");

  const profile = profileForRoles(roles);
  assert.equal(profile?.experience, "patient");
  assert.equal(profile?.panelTitle, "Portal do paciente");

  const active = modulesForRoles(roles);
  assert.deepEqual(
    active.map((m) => m.id),
    ["overview", "patient", "documents", "support-contacts", "account"]
  );
  assert.equal(active[0]?.title, "Início");
  assert.equal(active[1]?.title, "Meus atendimentos");
  assert.equal(active[2]?.title, "Meus documentos");
  assert.equal(active[2]?.href, "/painel/documentos");
  assert.equal(active[2]?.implemented, true);
  assert.equal(active[3]?.title, "Contatos de apoio");
  assert.equal(active[3]?.href, "/painel/contatos-apoio");
  assert.equal(active[3]?.implemented, true);

  const mobile = mobileNavigationForRoles(roles);
  assert.deepEqual(
    mobile.items.map((m) => m.id),
    ["overview", "patient", "documents"]
  );
  assert.equal(mobile.hasMore, true, "Minha conta permanece acessível pelo drawer mobile");
});

test("Secretary receives Professional Panel restricted strictly to overview, schedule, patients directory, and account", () => {
  const roles = [ROLES.SECRETARY];
  assert.equal(experienceForRoles(roles), "professional");
  assert.equal(profileForRoles(roles)?.badgeLabel, "Secretaria");

  const active = modulesForRoles(roles);
  assert.deepEqual(
    active.map((m) => m.id),
    ["overview", "schedule", "patients", "account"]
  );
  assert.equal(active.some((m) => m.id === "records"), false);
  assert.equal(active.some((m) => m.id === "issued-documents"), false);

  const patientsDefinition = PANEL_MODULES.find((mod) => mod.id === "patients");
  assert.deepEqual(patientsDefinition?.roles, [ROLES.DOCTOR, ROLES.SECRETARY]);
  for (const deniedRoles of [[ROLES.ADMIN], [ROLES.PATIENT]]) {
    assert.equal(
      modulesForRoles(deniedRoles).some((m) => m.id === "patients"),
      false,
      "Diretório de pacientes é operacional, nunca de ADMIN isolado ou paciente"
    );
  }
});

test("sectionForPath matches exact /painel and nested subroutes accurately across both experiences", () => {
  const titularRoles = [ROLES.DOCTOR, ROLES.ADMIN];
  const patientRoles = [ROLES.PATIENT];

  assert.equal(sectionForPath("/painel", titularRoles).activeId, "overview");
  assert.equal(sectionForPath("/painel/agenda", titularRoles).activeId, "schedule");
  assert.equal(sectionForPath("/painel/pacientes", titularRoles).activeId, "patients");
  assert.equal(
    sectionForPath("/painel/pacientes?paciente=abc", titularRoles).activeId,
    "patients"
  );
  assert.equal(sectionForPath("/painel/pacientes", [ROLES.SECRETARY]).activeId, "patients");
  assert.equal(sectionForPath("/painel/pacientes", [ROLES.ADMIN]).activeId, null);
  assert.equal(sectionForPath("/painel/pacientes", [ROLES.PATIENT]).activeId, null);
  assert.equal(sectionForPath("/painel/prontuarios", titularRoles).activeId, "records");
  assert.equal(
    sectionForPath("/painel/prontuarios?paciente=abc", titularRoles).activeId,
    "records"
  );
  assert.equal(sectionForPath("/painel/conteudos/novo", titularRoles).activeId, "content");
  assert.equal(sectionForPath("/painel/administracao", titularRoles).activeId, "admin");
  assert.equal(sectionForPath("/painel/conta", titularRoles).activeId, "account");
  assert.equal(sectionForPath("/painel/acompanhamento", patientRoles).activeId, "patient");
  assert.equal(sectionForPath("/painel/documentos", patientRoles).activeId, "documents");
  assert.equal(
    modulesForRoles([ROLES.PATIENT]).some((m) => m.id === "documents"),
    true,
    "Paciente recebe o módulo de documentos próprios"
  );
  for (const staffRoles of [
    [ROLES.DOCTOR, ROLES.ADMIN],
    [ROLES.SECRETARY],
    [ROLES.ADMIN],
  ]) {
    assert.equal(
      modulesForRoles(staffRoles).some((m) => m.id === "documents"),
      false,
      "Equipe e titular nunca recebem o cofre de documentos do paciente"
    );
  }
  assert.equal(sectionForPath("/painel/prontuarios", [ROLES.SECRETARY]).activeId, null);
  assert.equal(
    modulesForRoles([ROLES.SECRETARY]).some((m) => m.id === "records"),
    false,
    "Secretaria nunca recebe o módulo de prontuários"
  );
  assert.equal(
    modulesForRoles([ROLES.ADMIN]).some((m) => m.id === "records"),
    false,
    "ADMIN isolado nunca herda o módulo de prontuários"
  );
  assert.equal(
    modulesForRoles([ROLES.PATIENT]).some((m) => m.id === "records"),
    false,
    "Portal do paciente nunca expõe prontuários"
  );
  assert.equal(
    sectionForPath("/painel/documentos-emitidos", titularRoles).activeId,
    "issued-documents"
  );
  assert.equal(
    sectionForPath("/painel/documentos-emitidos?paciente=abc", titularRoles).activeId,
    "issued-documents"
  );
  for (const staffRoles of [[ROLES.SECRETARY], [ROLES.ADMIN], [ROLES.PATIENT]]) {
    assert.equal(
      modulesForRoles(staffRoles).some((m) => m.id === "issued-documents"),
      false,
      "Documentos emitidos são exclusivos do médico responsável"
    );
  }
  assert.equal(
    sectionForPath("/painel/documentos-emitidos", [ROLES.SECRETARY]).activeId,
    null
  );
  assert.equal(navigationForRoles([]).length, 0);
});

test("modern panel primitives and overview aggregator preserve RBAC, reduced-motion, WAI-ARIA tables/dialogs/tabs, and touch gestures", async () => {
  const fs = await import("node:fs");
  const path = await import("node:path");
  const root = process.cwd();

  const overviewSummary = fs.readFileSync(
    path.join(root, "src/modules/account/overview-summary.ts"),
    "utf8"
  );
  const appShell = fs.readFileSync(
    path.join(root, "src/components/dashboard/app-shell.tsx"),
    "utf8"
  );
  const dataTable = fs.readFileSync(
    path.join(root, "src/components/dashboard/data-table.tsx"),
    "utf8"
  );
  const panelDialog = fs.readFileSync(
    path.join(root, "src/components/dashboard/panel-dialog.tsx"),
    "utf8"
  );
  const panelTabs = fs.readFileSync(
    path.join(root, "src/components/dashboard/panel-tabs.tsx"),
    "utf8"
  );

  assert.match(overviewSummary, /import "server-only";/);
  assert.match(overviewSummary, /PERMISSIONS\.APPOINTMENT_WRITE/);
  assert.match(overviewSummary, /PERMISSIONS\.CONTENT_WRITE/);
  assert.match(overviewSummary, /PERMISSIONS\.SETTINGS_MANAGE/);
  assert.match(overviewSummary, /PERMISSIONS\.PATIENT_PORTAL/);

  assert.match(appShell, /MotionConfig reducedMotion="user"/);
  assert.match(appShell, /drag="x"/);

  assert.match(dataTable, /useReactTable/);
  assert.match(dataTable, /aria-sort=/);
  assert.match(dataTable, /scope="col"/);

  assert.match(panelDialog, /role="dialog"/);
  assert.match(panelDialog, /aria-modal="true"/);
  assert.match(panelDialog, /drag="x"/);
  assert.match(panelDialog, /onCloseRef/);
  assert.match(panelDialog, /!document\.querySelector\('\[role="dialog"\]'\)/);
  assert.doesNotMatch(panelDialog, /\}, \[open, onClose\]\);/);

  assert.match(panelTabs, /role="tablist"/);
  assert.match(panelTabs, /role="tab"/);
  assert.match(panelTabs, /role="tabpanel"/);
  assert.match(panelTabs, /\.agenda-timegrid-scroll/);
  assert.match(panelTabs, /\.data-table-scroll/);

  const staffAgendaWorkspace = fs.readFileSync(
    path.join(root, "src/components/scheduling/staff-agenda-workspace.tsx"),
    "utf8"
  );
  assert.match(staffAgendaWorkspace, /activeRemoteRangeRef/);
  assert.match(staffAgendaWorkspace, />\s*Detalhes\s*</);
  assert.match(staffAgendaWorkspace, />\s*Ficha\s*</);
  assert.match(staffAgendaWorkspace, /onUpdateException=\{handleUpdateException\}/);
});

