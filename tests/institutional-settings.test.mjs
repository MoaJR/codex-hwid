import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { ROLES } from "../src/modules/access/policy.mjs";
import { modulesForRoles, sectionForPath } from "../src/modules/account/panel-access.mjs";
import {
  buildPublicInstitutionalView,
  formatPhoneHref,
  isValidInstitutionalEmail,
  normalizeInstitutionalSettingsInput,
  PROFESSIONAL_TITLE_MODES,
  resolveProfessionalPresentation,
  splitSafeParagraphs,
} from "../src/modules/settings/institutional.mjs";

const ROOT = process.cwd();

test("qualification toggle resolves Psiquiatra vs Pós Graduado em Psiquiatria and suppresses public RQE in postgrad mode", () => {
  const specialist = resolveProfessionalPresentation(PROFESSIONAL_TITLE_MODES.PSYCHIATRIST);
  assert.equal(specialist.titleLabel, "Psiquiatra");
  assert.equal(specialist.portraitSubtitle, "Médico — Psiquiatra");
  assert.equal(specialist.showsRqePublicly, true);

  const postgrad = resolveProfessionalPresentation(
    PROFESSIONAL_TITLE_MODES.POSTGRAD_PSYCHIATRY
  );
  assert.equal(postgrad.titleLabel, "Pós Graduado em Psiquiatria");
  assert.equal(postgrad.portraitSubtitle, "Médico — Pós Graduado em Psiquiatria");
  assert.equal(postgrad.showsRqePublicly, false);

  const fallback = resolveProfessionalPresentation("UNKNOWN_VALUE");
  assert.equal(fallback.mode, PROFESSIONAL_TITLE_MODES.PSYCHIATRIST);
  assert.equal(fallback.titleLabel, "Psiquiatra");
});

test("buildPublicInstitutionalView projects pending defaults when blank and adapts credentials/contact/LGPD when filled", () => {
  const emptyView = buildPublicInstitutionalView(null, { name: "Dr. Douglas Vaz" });
  assert.equal(emptyView.titleLabel, "Psiquiatra");
  assert.equal(emptyView.credentialsLine, null);
  assert.equal(emptyView.hasConfirmedCredentials, false);
  assert.equal(emptyView.contact.hasConfirmedContact, false);
  assert.equal(emptyView.lgpd.hasConfirmedChannel, false);
  assert.equal(emptyView.lgpd.controllerName, "Dr. Douglas Vaz");
  assert.deepEqual(emptyView.completion, {
    credentialsReady: false,
    contactReady: false,
    lgpdReady: false,
    completedCount: 0,
    totalCount: 3,
  });

  const sampleRecord = {
    professionalTitleMode: "PSYCHIATRIST",
    crm: " CRM-SP 000000 ",
    rqe: " RQE 00000 ",
    biography: "Formação médica.\r\n\r\nAtuação em saúde mental.",
    contactEmail: "Atendimento@Local.Test",
    contactPhone: "+55 (11) 90000-0000",
    clinicAddress: "Av. Exemplo, 100\nSão Paulo - SP",
    serviceHours: "Seg a sex, 9h às 18h",
    lgpdContactEmail: "Privacidade@Local.Test",
    lgpdControllerName: "Dr. Douglas Vaz",
  };

  const specialistView = buildPublicInstitutionalView(sampleRecord);
  assert.equal(specialistView.titleLabel, "Psiquiatra");
  assert.equal(specialistView.credentialsLine, "CRM-SP 000000 • RQE 00000");
  assert.deepEqual(specialistView.biographyParagraphs, [
    "Formação médica.",
    "Atuação em saúde mental.",
  ]);
  assert.equal(specialistView.contact.email, "atendimento@local.test");
  assert.equal(specialistView.contact.phoneHref, "tel:+5511900000000");
  assert.deepEqual(specialistView.contact.addressLines, [
    "Av. Exemplo, 100",
    "São Paulo - SP",
  ]);
  assert.equal(specialistView.lgpd.contactEmail, "privacidade@local.test");
  assert.equal(specialistView.lgpd.hasConfirmedChannel, true);
  assert.equal(specialistView.completion.completedCount, 3);

  const postgradView = buildPublicInstitutionalView({
    ...sampleRecord,
    professionalTitleMode: "POSTGRAD_PSYCHIATRY",
  });
  assert.equal(postgradView.titleLabel, "Pós Graduado em Psiquiatria");
  assert.equal(postgradView.publicRqe, null);
  assert.equal(postgradView.credentialsLine, "CRM-SP 000000");
});

test("normalization helpers sanitize inputs, convert blanks to null, and validate emails/phones", () => {
  const normalized = normalizeInstitutionalSettingsInput({
    professionalTitleMode: "POSTGRAD_PSYCHIATRY",
    crm: "   ",
    rqe: "RQE 123",
    biography: "Linha 1\r\n\u0007Linha 2",
    contactEmail: "  CONTATO@LOCAL.TEST ",
    contactPhone: "",
    clinicAddress: "   ",
    serviceHours: "9h às 18h",
    lgpdContactEmail: "",
    lgpdControllerName: "  ",
  });

  assert.deepEqual(normalized, {
    professionalTitleMode: "POSTGRAD_PSYCHIATRY",
    crm: null,
    rqe: "RQE 123",
    biography: "Linha 1\nLinha 2",
    contactEmail: "contato@local.test",
    contactPhone: null,
    clinicAddress: null,
    serviceHours: "9h às 18h",
    lgpdContactEmail: null,
    lgpdControllerName: null,
  });

  assert.equal(isValidInstitutionalEmail("privacidade@drdouglasvaz.com.br"), true);
  assert.equal(isValidInstitutionalEmail("invalido-sem-dominio"), false);
  assert.equal(formatPhoneHref("(11) 98888-7777"), "tel:11988887777");
  assert.equal(formatPhoneHref("123"), null);
  assert.deepEqual(splitSafeParagraphs("  A \n\n B \n "), ["A", "B"]);
});

test("panel navigation highlights Administração on /painel/administracao/configuracoes without duplicating modules", () => {
  const titularRoles = [ROLES.DOCTOR, ROLES.ADMIN];
  const modules = modulesForRoles(titularRoles);
  assert.equal(modules.length, 7);
  assert.equal(
    sectionForPath("/painel/administracao/configuracoes", titularRoles).activeId,
    "admin"
  );
});

test("security & LGPD guards: /painel/administracao/configuracoes and /api/admin/settings enforce settings.manage, optimistic version, audit, and zero patient queries", () => {
  const settingsPage = fs.readFileSync(
    path.join(ROOT, "src/app/painel/administracao/configuracoes/page.tsx"),
    "utf8"
  );
  const settingsApi = fs.readFileSync(
    path.join(ROOT, "src/app/api/admin/settings/route.ts"),
    "utf8"
  );
  const settingsStore = fs.readFileSync(
    path.join(ROOT, "src/modules/settings/settings-store.ts"),
    "utf8"
  );
  const settingsForm = fs.readFileSync(
    path.join(ROOT, "src/components/admin/institutional-settings-form.tsx"),
    "utf8"
  );

  assert.match(settingsPage, /requirePermissionPage\(PERMISSIONS\.SETTINGS_MANAGE\)/);

  assert.match(settingsApi, /validateCanonicalOrigin/);
  assert.match(settingsApi, /PERMISSIONS\.SETTINGS_MANAGE/);
  assert.match(settingsApi, /readBoundedJson/);
  assert.match(settingsApi, /\.strict\(\)/);
  assert.match(settingsApi, /consumeApiRateLimit/);

  assert.match(settingsStore, /import "server-only";/);
  assert.match(settingsStore, /\$executeRaw`SELECT pg_advisory_xact_lock/);
  assert.match(settingsStore, /VERSION_CONFLICT/);
  assert.match(settingsStore, /CLINIC_SETTINGS_UPDATED/);
  assert.doesNotMatch(
    settingsStore,
    /prisma\.patient|prisma\.appointment|prisma\.careAssignment|tx\.patient|tx\.appointment/
  );

  assert.match(settingsForm, /role="switch"/);
  assert.match(settingsForm, /Pós Graduado em Psiquiatria/);
  assert.match(settingsForm, /Psiquiatra/);
});
