import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canAccess, PERMISSIONS, ROLES } from "../src/modules/access/policy.mjs";
import { modulesForRoles, sectionForPath } from "../src/modules/account/panel-access.mjs";
import {
  canonicalizeSupportContactContent,
  parseSupportContactCanonicalContent,
  SUPPORT_CONTACT_CONSENT_TEXT,
  SUPPORT_CONTACT_CONSENT_VERSION,
  SUPPORT_CONTACT_FIELD_LIMITS,
  SUPPORT_CONTACT_MAX_ACTIVE,
} from "../src/modules/clinical/support-contact-content.mjs";
import { buildPatientRecordExportHtml } from "../src/modules/clinical/record-export-format.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const CONTENT = "src/modules/clinical/support-contact-content.mjs";
const STORE = "src/modules/clinical/support-contacts-store.ts";
const ROUTE = "src/app/api/paciente/support-contacts/route.ts";
const REVOKE_ROUTE = "src/app/api/paciente/support-contacts/[id]/revoke/route.ts";
const PAGE = "src/app/painel/contatos-apoio/page.tsx";
const COMPONENT = "src/components/clinical/patient-support-contacts.tsx";
const GUARDS = "src/server/auth/guards.ts";
const SUMMARY_STORE = "src/modules/clinical/summary-store.ts";
const SUMMARY_UI = "src/components/clinical/patient-clinical-summary.tsx";
const EXPORT_STORE = "src/modules/clinical/record-export.ts";
const MIGRATION = "prisma/migrations/20261218120000_add_patient_support_contact/migration.sql";
const SCHEMA = "prisma/schema.prisma";

test("contato de apoio: três campos fixos, canonização determinística e telefone restrito", () => {
  assert.equal(SUPPORT_CONTACT_CONSENT_VERSION, "1");
  assert.equal(SUPPORT_CONTACT_MAX_ACTIVE, 5);
  assert.equal(SUPPORT_CONTACT_FIELD_LIMITS.name, 120);
  assert.equal(SUPPORT_CONTACT_FIELD_LIMITS.relationship, 60);
  assert.equal(SUPPORT_CONTACT_FIELD_LIMITS.phone, 24);
  assert.ok(SUPPORT_CONTACT_CONSENT_TEXT.includes("revogar"));

  const ok = canonicalizeSupportContactContent({
    name: "  Contato   Fictício  ",
    relationship: " Irmã ",
    phone: "+55 (11) 90000-0000",
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.normalized.name, "Contato Fictício");
  assert.equal(ok.normalized.relationship, "Irmã");
  assert.equal(ok.normalized.phone, "+55 (11) 90000-0000");
  assert.equal(
    ok.canonical,
    '{"name":"Contato Fictício","relationship":"Irmã","phone":"+55 (11) 90000-0000"}'
  );
  // Ordem fixa: mesma entrada em ordem diferente produz o mesmo canônico
  const reordered = canonicalizeSupportContactContent({
    phone: "+55 (11) 90000-0000",
    relationship: " Irmã ",
    name: "  Contato   Fictício  ",
  });
  assert.equal(reordered.canonical, ok.canonical);
  assert.deepEqual(parseSupportContactCanonicalContent(ok.canonical), ok.normalized);

  // Relação é opcional — e o canônico sem relação continua legível na volta
  const minimal = canonicalizeSupportContactContent({ name: "Ana", phone: "11988887777" });
  assert.equal(minimal.ok, true);
  assert.equal(minimal.normalized.relationship, "");
  assert.deepEqual(parseSupportContactCanonicalContent(minimal.canonical), minimal.normalized);

  // Rejeições explícitas
  assert.equal(canonicalizeSupportContactContent(null).code, "CONTENT_INVALID");
  assert.equal(
    canonicalizeSupportContactContent({ name: "Ana", phone: "11988887777", extra: "x" }).code,
    "CONTENT_UNKNOWN_FIELD"
  );
  assert.equal(canonicalizeSupportContactContent({ name: "Ana" }).code, "CONTENT_EMPTY");
  assert.equal(
    canonicalizeSupportContactContent({ name: "A", phone: "11988887777" }).code,
    "CONTENT_FIELD_INVALID"
  );
  assert.equal(
    canonicalizeSupportContactContent({ name: "Ana", phone: "123" }).code,
    "CONTENT_FIELD_INVALID"
  );
  assert.equal(
    canonicalizeSupportContactContent({ name: "Ana", phone: "<script>alert(1)</script>" }).code,
    "CONTENT_FIELD_INVALID"
  );
  assert.equal(
    canonicalizeSupportContactContent({ name: "x".repeat(121), phone: "11988887777" }).code,
    "CONTENT_FIELD_INVALID"
  );
  assert.equal(parseSupportContactCanonicalContent("{}"), null);
  assert.equal(parseSupportContactCanonicalContent("nao-json"), null);

  // Módulo puro: sem banco, env, rede ou log
  const content = read(CONTENT);
  assert.equal(/process\.env|console\.|fetch\(|prisma/i.test(content), false);
});

test("contato de apoio: permissão exclusiva do próprio paciente, nunca equipe ou médico", () => {
  const patient = { userId: "pat-1", roles: [ROLES.PATIENT] };
  const other = { userId: "pat-2", roles: [ROLES.PATIENT] };
  const doctor = { userId: "doc-1", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const secretary = { userId: "sec-1", roles: [ROLES.SECRETARY] };
  const admin = { userId: "adm-1", roles: [ROLES.ADMIN] };

  assert.equal(PERMISSIONS.PATIENT_SUPPORT_CONTACT, "patient.support-contact");
  assert.equal(
    canAccess(patient, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: "pat-1" }),
    true
  );
  assert.equal(
    canAccess(patient, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: "pat-2" }),
    false
  );
  assert.equal(canAccess(patient, PERMISSIONS.PATIENT_SUPPORT_CONTACT, {}), false);
  assert.equal(canAccess(other, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: "pat-1" }), false);
  assert.equal(canAccess(doctor, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: "doc-1" }), false);
  assert.equal(canAccess(secretary, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: "sec-1" }), false);
  assert.equal(canAccess(admin, PERMISSIONS.PATIENT_SUPPORT_CONTACT, { patientUserId: "adm-1" }), false);
  // O médico continua lendo apenas por dentro do escopo clínico
  assert.equal(canAccess(doctor, PERMISSIONS.CLINICAL_READ), true);
  assert.equal(canAccess(patient, PERMISSIONS.CLINICAL_READ), false);

  // Módulo de navegação dedicado ao paciente, fora da barra inferior e da equipe
  const patientModules = modulesForRoles([ROLES.PATIENT]);
  const support = patientModules.find((m) => m.id === "support-contacts");
  assert.equal(support?.href, "/painel/contatos-apoio");
  assert.equal(support?.title, "Contatos de apoio");
  assert.equal(support?.mobilePriority, null);
  assert.equal(sectionForPath("/painel/contatos-apoio", [ROLES.PATIENT]).activeId, "support-contacts");
  for (const staffRoles of [[ROLES.DOCTOR, ROLES.ADMIN], [ROLES.SECRETARY], [ROLES.ADMIN]]) {
    assert.equal(
      modulesForRoles(staffRoles).some((m) => m.id === "support-contacts"),
      false,
      "Equipe e titular nunca recebem o módulo de contatos de apoio"
    );
  }
});

test("domínio dos contatos de apoio: cifrado, com consentimento, limite e auditoria sem PII", () => {
  const store = read(STORE);
  const code = store.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  assert.match(store, /import "server-only";/);
  assert.match(store, /canAccess\(actor, PERMISSIONS\.PATIENT_SUPPORT_CONTACT/);
  assert.match(store, /if \(!canUseOwnSupportContacts\(actor\)\) return \{ ok: false, code: "FORBIDDEN" \};/);

  // Titularidade derivada da sessão — nenhum patientId vem do cliente
  assert.match(store, /where: \{ userId: actor\.userId \}/);
  assert.equal(/input\.patientId|body\.patientId|patientId: input/.test(code), false);

  // Envelope por registro + falha fechado sem chave
  assert.match(store, /resourceType: "PatientSupportContact"/);
  assert.match(store, /field: "contact"/);
  assert.match(store, /if \(!keyRing\) return \{ ok: false, code: "ENCRYPTION_UNAVAILABLE" \};/);
  assert.match(store, /return \{ ok: false, code: "INTEGRITY_MISMATCH" \};/);
  assert.equal(/contentCiphertext: canonical|contentCiphertext: content\b/.test(code), false);

  // Consentimento explícito, versão persistida e limite de ativos
  assert.match(store, /if \(input\?\.consentAccepted !== true\) return \{ ok: false, code: "CONSENT_REQUIRED" \};/);
  assert.match(store, /consentVersion: SUPPORT_CONTACT_CONSENT_VERSION/);
  assert.match(store, /consentGrantedAt: now/);
  assert.match(store, /activeCount >= SUPPORT_CONTACT_MAX_ACTIVE/);
  assert.match(store, /code: "MAX_ACTIVE"/);

  // Revogação é aditiva (sem exclusão física) e versionada
  assert.match(store, /revokedAt: now/);
  assert.match(store, /revokedByUserId: actor\.userId/);
  assert.match(store, /version: \{ increment: 1 \}/);
  assert.equal(/\.delete\(|\.deleteMany\(/.test(code), false);
  assert.match(store, /SUPPORT_CONTACT_REVOKED/);
  assert.match(store, /SUPPORT_CONTACT_REVOKE_DENIED/);

  // Auditoria sem PII: nenhum evento carrega nome, relação ou telefone
  const auditCalls = store.split("recordAuditEvent").slice(1);
  assert.ok(auditCalls.length >= 2);
  for (const call of auditCalls) {
    const snippet = call.slice(0, 320);
    assert.equal(/name:|phone:|relationship:|contact:|message:/i.test(snippet), false);
    assert.equal(/console\./.test(snippet), false);
  }
  assert.match(store, /action: "SUPPORT_CONTACT_CREATED"/);

  // Visão clínica só devolve contatos ativos e nunca é usada fora de escopo clínico
  assert.match(store, /where: \{ patientId, revokedAt: null \}/);
  const summary = read(SUMMARY_STORE);
  assert.match(summary, /loadActiveSupportContactsForClinicalView\(patient\.id\)/);
  assert.match(summary, /supportContacts: contactsResult\.contacts/);
  assert.match(summary, /if \(!isDoctor\(actor\)\) return \{ ok: false, code: "FORBIDDEN" \};/);
  assert.match(read(EXPORT_STORE), /loadActiveSupportContactsForClinicalView\(patient\.id\)/);
  assert.match(read(EXPORT_STORE), /supportContacts: contactsResult\.contacts/);
});

test("rotas e UI dos contatos de apoio: origem, rate limit, consentimento, estados acessíveis", () => {
  const route = read(ROUTE);
  assert.match(route, /export const dynamic = "force-dynamic";/);
  assert.match(route, /getVerifiedActor\(request\.headers\)/);
  assert.match(route, /validateCanonicalOrigin\(request\)/);
  assert.match(route, /readBoundedJson\(request, MAX_CONTACT_BODY_BYTES\)/);
  assert.match(route, /consumeApiRateLimit\(\s*prisma,\s*"patient:support-contacts-write",\s*actor\.userId,\s*10,\s*60_000\s*\)/);
  assert.match(route, /"Cache-Control": "no-store"/);
  assert.match(route, /consentAccepted: z\.literal\(true\)/);
  assert.match(route, /\.strict\(\)/);
  assert.match(route, /parsed\.data\.consentVersion !== SUPPORT_CONTACT_CONSENT_VERSION/);
  assert.match(route, /CONSENT_VERSION_MISMATCH/);
  assert.equal(/console\./.test(route), false);
  assert.equal(/patientId/.test(route), false, "nenhum patientId vem do cliente");

  const revoke = read(REVOKE_ROUTE);
  assert.match(revoke, /export const dynamic = "force-dynamic";/);
  assert.match(revoke, /validateCanonicalOrigin\(request\)/);
  assert.match(revoke, /z\.string\(\)\.uuid\(\)/);
  assert.match(revoke, /const RevokeSchema = z\.object\(\{ version: z\.number\(\)\.int\(\)\.min\(1\) \}\)\.strict\(\);/);
  assert.match(revoke, /"patient:support-contacts-write"/);
  assert.match(revoke, /revokeOwnSupportContact\(actor,/);
  assert.equal(/console\./.test(revoke), false);

  const guards = read(GUARDS);
  assert.match(guards, /export async function requirePatientSupportContactPage/);
  assert.match(guards, /canAccess\(actor, PERMISSIONS\.PATIENT_SUPPORT_CONTACT, \{ patientUserId: actor\.userId \}\)/);

  const page = read(PAGE);
  assert.match(page, /requirePatientSupportContactPage\(\)/);
  assert.match(page, /listOwnSupportContacts\(actor\)/);
  assert.match(page, /<PatientSupportContactsWorkspace/);
  assert.equal(/searchParams|patientId/.test(page), false, "página não aceita titular do cliente");

  const component = read(COMPONENT);
  assert.match(component, /"use client";/);
  assert.match(component, /fetch\("\/api\/paciente\/support-contacts", \{/);
  assert.match(component, /\/api\/paciente\/support-contacts\/\$\{item\.id\}\/revoke/);
  assert.match(component, /consentAccepted: true/);
  assert.match(component, /consentVersion,/);
  assert.match(component, /id="contato-nome"/);
  assert.match(component, /id="contato-telefone"/);
  assert.match(component, /id="contato-consentimento"/);
  assert.match(component, /role="alert"/);
  assert.match(component, /role="status"/);
  assert.match(component, /aria-busy=/);
  assert.equal(/useId\(/.test(component), false, "IDs estáticos evitam divergência de hidratação");
  assert.equal(/dangerouslySetInnerHTML/.test(component), false);

  const summaryUi = read(SUMMARY_UI);
  assert.match(summaryUi, /Contatos de apoio autorizados pelo paciente/);
  assert.match(summaryUi, /supportContacts/);
  assert.equal(/dangerouslySetInnerHTML/.test(summaryUi), false);
});

test("persistência do contato de apoio: migration aditiva, checks e cópia integral escapada", () => {
  const schema = read(SCHEMA);
  assert.match(schema, /model PatientSupportContact \{/);
  assert.match(schema, /contentCiphertext String/);
  assert.match(schema, /consentVersion\s+String/);
  assert.match(schema, /revokedAt\s+DateTime\?/);
  assert.match(schema, /supportContacts\s+PatientSupportContact\[\]/);

  const migration = read(MIGRATION);
  assert.match(migration, /CREATE TABLE "PatientSupportContact"/);
  assert.match(migration, /PatientSupportContact_version_positive_chk/);
  assert.match(migration, /PatientSupportContact_consent_version_chk/);
  assert.match(migration, /PatientSupportContact_revoked_integrity_chk/);
  assert.match(migration, /ON DELETE RESTRICT/);
  assert.equal(/DROP |TRUNCATE|DELETE FROM/i.test(migration), false, "migration aditiva");

  const html = buildPatientRecordExportHtml({
    patientName: "Paciente Fictício",
    doctorName: "Dr. Douglas Vaz",
    generatedAt: "2026-12-18T12:00:00.000Z",
    summary: null,
    supportContacts: [
      { name: "Contato <script>alert(1)</script>", relationship: "Irmã", phone: "+55 (11) 90000-0000" },
      { name: "", relationship: "", phone: "" },
    ],
    encounters: [],
    documents: [],
  });
  assert.match(html, /Contatos de apoio autorizados pelo paciente/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.match(html, /Irmã/);
  assert.match(html, /\+55 \(11\) 90000-0000/);

  const empty = buildPatientRecordExportHtml({ supportContacts: [] });
  assert.match(empty, /Nenhum contato de apoio ativo informado pelo paciente\./);
});

test("documentação registra contatos de apoio com consentimento e a nova contagem de rotas", () => {
  const routes = read("docs/ROUTES.md");
  assert.match(routes, /\/api\/paciente\/support-contacts/);
  assert.match(routes, /\/painel\/contatos-apoio/);
  assert.match(routes, /25 páginas e 43 route handlers/);
  assert.equal(routes.includes("24 páginas e 36 route handlers"), false);

  assert.match(read("docs/PERMISSIONS.md"), /patient\.support-contact/);
  assert.match(read("docs/PRIVACY.md"), /contatos de apoio/i);
  assert.match(read("docs/DATABASE.md"), /PatientSupportContact/);
  assert.match(read("docs/DECISIONS.md"), /Contatos de apoio autorizados pelo paciente/);
  assert.match(read("docs/UX_NAVIGATION.md"), /Contatos de apoio/);
  assert.match(read("docs/SECURITY.md"), /SUPPORT_CONTACT_CREATED/);
  assert.match(read("src/app/privacidade/page.tsx"), /contatos de apoio/i);
});
