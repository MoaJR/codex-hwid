import test from "node:test";
import assert from "node:assert/strict";
import { ROLES } from "../src/modules/access/policy.mjs";
import {
  experienceForRoles,
  mobileNavigationForRoles,
  modulesForRoles,
  navigationForRoles,
  profileForRoles,
  sectionForPath,
} from "../src/modules/account/panel-access.mjs";

test("Dr. Douglas Vaz (DOCTOR + ADMIN) receives unified 5-module Professional Panel without role switcher or duplicates", () => {
  const roles = [ROLES.DOCTOR, ROLES.ADMIN];
  assert.equal(experienceForRoles(roles), "professional");

  const profile = profileForRoles(roles);
  assert.equal(profile?.id, "titular");
  assert.equal(profile?.panelTitle, "Painel profissional");
  assert.equal(profile?.badgeLabel, "Médico e administrador");

  const active = modulesForRoles(roles);
  const activeIds = active.map((m) => m.id);
  assert.equal(new Set(activeIds).size, activeIds.length, "Zero duplicate module IDs");
  assert.deepEqual(activeIds, ["overview", "schedule", "content", "admin", "account"]);

  const activeMobile = mobileNavigationForRoles(roles);
  assert.deepEqual(
    activeMobile.items.map((m) => m.id),
    ["overview", "schedule", "content"]
  );
  assert.equal(activeMobile.hasMore, true);
  assert.equal(activeMobile.items.some((m) => m.id === "admin"), false);
});

test("Patient receives dedicated 3-module Patient Portal isolated from professional modules", () => {
  const roles = [ROLES.PATIENT];
  assert.equal(experienceForRoles(roles), "patient");

  const profile = profileForRoles(roles);
  assert.equal(profile?.experience, "patient");
  assert.equal(profile?.panelTitle, "Portal do paciente");

  const active = modulesForRoles(roles);
  assert.deepEqual(
    active.map((m) => m.id),
    ["overview", "patient", "account"]
  );
  assert.equal(active[0]?.title, "Início");
  assert.equal(active[1]?.title, "Meus atendimentos");

  const mobile = mobileNavigationForRoles(roles);
  assert.deepEqual(
    mobile.items.map((m) => m.id),
    ["overview", "patient", "account"]
  );
  assert.equal(mobile.hasMore, false);
});

test("Secretary receives Professional Panel restricted strictly to overview, schedule, and account", () => {
  const roles = [ROLES.SECRETARY];
  assert.equal(experienceForRoles(roles), "professional");
  assert.equal(profileForRoles(roles)?.badgeLabel, "Secretaria");

  const active = modulesForRoles(roles);
  assert.deepEqual(
    active.map((m) => m.id),
    ["overview", "schedule", "account"]
  );
});

test("sectionForPath matches exact /painel and nested subroutes accurately across both experiences", () => {
  const titularRoles = [ROLES.DOCTOR, ROLES.ADMIN];
  const patientRoles = [ROLES.PATIENT];

  assert.equal(sectionForPath("/painel", titularRoles).activeId, "overview");
  assert.equal(sectionForPath("/painel/agenda", titularRoles).activeId, "schedule");
  assert.equal(sectionForPath("/painel/conteudos/novo", titularRoles).activeId, "content");
  assert.equal(sectionForPath("/painel/administracao", titularRoles).activeId, "admin");
  assert.equal(sectionForPath("/painel/conta", titularRoles).activeId, "account");
  assert.equal(sectionForPath("/painel/acompanhamento", patientRoles).activeId, "patient");
  assert.equal(navigationForRoles([]).length, 0);
});
