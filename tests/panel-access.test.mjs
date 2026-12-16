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

test("Dr. Douglas Vaz (DOCTOR + ADMIN) receives unified Professional Panel without role switcher or duplicate modules", () => {
  const roles = [ROLES.DOCTOR, ROLES.ADMIN];
  assert.equal(experienceForRoles(roles), "professional");

  const profile = profileForRoles(roles);
  assert.equal(profile?.id, "titular");
  assert.equal(profile?.panelTitle, "Painel profissional");
  assert.equal(profile?.badgeLabel, "Médico e administrador");

  // Active implemented modules in Marco 2 (schedule remains false until Marco 3)
  const active = modulesForRoles(roles);
  const activeIds = active.map((m) => m.id);
  assert.equal(new Set(activeIds).size, activeIds.length, "Zero duplicate module IDs");
  assert.deepEqual(activeIds, ["overview", "content", "admin", "account"]);

  const activeMobile = mobileNavigationForRoles(roles);
  assert.deepEqual(
    activeMobile.items.map((m) => m.id),
    ["overview", "content", "account"]
  );
  assert.equal(activeMobile.hasMore, true, "Admin stays in drawer behind 'Mais'");

  // Full catalog union (including planned modules) still produces zero duplicates
  const full = modulesForRoles(roles, { includeUnimplemented: true });
  assert.deepEqual(
    full.map((m) => m.id),
    ["overview", "schedule", "content", "admin", "account"]
  );
});

test("Patient receives dedicated Patient Portal experience isolated from professional modules", () => {
  const roles = [ROLES.PATIENT];
  assert.equal(experienceForRoles(roles), "patient");

  const profile = profileForRoles(roles);
  assert.equal(profile?.experience, "patient");
  assert.equal(profile?.panelTitle, "Portal do paciente");

  const active = modulesForRoles(roles);
  assert.deepEqual(
    active.map((m) => m.id),
    ["overview", "account"]
  );
  assert.equal(active[0]?.title, "Início");

  const full = modulesForRoles(roles, { includeUnimplemented: true });
  assert.deepEqual(
    full.map((m) => m.id),
    ["overview", "patient", "account"]
  );
});

test("Secretary receives Professional Panel restricted strictly to operational grants", () => {
  const roles = [ROLES.SECRETARY];
  assert.equal(experienceForRoles(roles), "professional");
  assert.equal(profileForRoles(roles)?.badgeLabel, "Secretaria");

  const full = modulesForRoles(roles, { includeUnimplemented: true });
  assert.deepEqual(
    full.map((m) => m.id),
    ["overview", "schedule", "account"]
  );
});

test("Mobile bottom navigation caps at 3 items and never includes admin", () => {
  const titularRoles = [ROLES.DOCTOR, ROLES.ADMIN];
  const mobileFull = mobileNavigationForRoles(titularRoles, { includeUnimplemented: true });

  assert.equal(mobileFull.items.length, 3);
  assert.equal(
    mobileFull.items.some((m) => m.id === "admin"),
    false,
    "Admin module must never enter mobile bottom navigation"
  );
  assert.equal(mobileFull.hasMore, true);
});

test("sectionForPath matches exact /painel and nested subroutes accurately", () => {
  const roles = [ROLES.DOCTOR, ROLES.ADMIN];
  assert.equal(sectionForPath("/painel", roles).activeId, "overview");
  assert.equal(sectionForPath("/painel/conta", roles).activeId, "account");
  assert.equal(
    sectionForPath("/painel/conteudos/novo", roles, { includeUnimplemented: true }).activeId,
    "content"
  );
  assert.equal(navigationForRoles([]).length, 0);
});
