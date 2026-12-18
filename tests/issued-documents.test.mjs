import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canAccess, PERMISSIONS, ROLES } from "../src/modules/access/policy.mjs";
import { PANEL_MODULES } from "../src/modules/account/panel-access.mjs";
import {
  canonicalizeIssuedDocumentContent,
  ISSUED_DOCUMENT_TYPE_LABELS,
  ISSUED_DOCUMENT_TYPE_LIMITS,
  ISSUED_DOCUMENT_TYPE_ORDER,
  ISSUED_DOCUMENT_TYPES,
  isIssuedDocumentType,
  parseIssuedDocumentCanonicalContent,
} from "../src/modules/clinical/issued-document-content.mjs";
import {
  buildIssuedDocumentFilename,
  buildIssuedDocumentHtml,
  ISSUED_DOCUMENT_PRINT_DISCLAIMER,
} from "../src/modules/clinical/issued-document-format.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

const STORE = "src/modules/clinical/issued-documents-store.ts";
const ROUTE = "src/app/api/clinical/issued-documents/route.ts";
const PRINT_ROUTE = "src/app/api/clinical/issued-documents/[id]/print/route.ts";
const PATIENT_ROUTE = "src/app/api/paciente/issued-documents/route.ts";
const PATIENT_DOWNLOAD_ROUTE =
  "src/app/api/paciente/issued-documents/[id]/download/route.ts";
const COMPONENT = "src/components/clinical/issued-document-workspace.tsx";
const PATIENT_WORKSPACE = "src/components/clinical/patient-documents-workspace.tsx";
const PAGE = "src/app/painel/documentos-emitidos/page.tsx";
const PAGE_LOADING = "src/app/painel/documentos-emitidos/loading.tsx";
const PRONTUARIOS_PAGE = "src/app/painel/prontuarios/(lista)/page.tsx";
const AGENDA_DRAWER = "src/components/scheduling/staff-appointment-drawer.tsx";
const PATIENT_PAGE = "src/app/painel/documentos/page.tsx";
const CLINICAL_ROUTE = "src/server/http/clinical-route.ts";
const MIGRATION =
  "prisma/migrations/20261218130000_add_issued_clinical_document/migration.sql";

test("documento emitido: quatro tipos fixos, canonização determinística e limites", () => {
  assert.deepEqual([...ISSUED_DOCUMENT_TYPE_ORDER], [
    "SIMPLE_PRESCRIPTION",
    "MEDICAL_CERTIFICATE",
    "EXAM_REQUEST",
    "CLINICAL_REPORT",
  ]);
  for (const type of ISSUED_DOCUMENT_TYPE_ORDER) {
    assert.equal(isIssuedDocumentType(type), true);
    assert.equal(typeof ISSUED_DOCUMENT_TYPE_LABELS[type], "string");
  }
  assert.equal(isIssuedDocumentType("CONTROLLED_C1"), false);
  assert.equal(canonicalizeIssuedDocumentContent("CONTROLLED_C1", {}).code, "TYPE_INVALID");
  assert.equal(ISSUED_DOCUMENT_TYPE_LIMITS.SIMPLE_PRESCRIPTION.itemsMax, 10);
  assert.equal(ISSUED_DOCUMENT_TYPE_LIMITS.EXAM_REQUEST.examsMax, 20);
  assert.equal(ISSUED_DOCUMENT_TYPE_LIMITS.CLINICAL_REPORT.bodyText, 8000);
  assert.equal(ISSUED_DOCUMENT_TYPE_LIMITS.MEDICAL_CERTIFICATE.leaveDaysMax, 365);

  const prescription = canonicalizeIssuedDocumentContent(
    ISSUED_DOCUMENT_TYPES.SIMPLE_PRESCRIPTION,
    {
      items: [
        {
          quantity: " 1 caixa ",
          posology: " 1 comprimido à noite ",
          presentation: " 50 mg ",
          medication: " Medicamento Fictício ",
        },
      ],
      guidance: " Retornar em 30 dias. ",
    }
  );
  assert.equal(prescription.ok, true);
  assert.equal(prescription.normalized.items[0].medication, "Medicamento Fictício");
  assert.equal(
    prescription.canonical,
    '{"items":[{"medication":"Medicamento Fictício","presentation":"50 mg","posology":"1 comprimido à noite","quantity":"1 caixa"}],"guidance":"Retornar em 30 dias."}'
  );
  assert.deepEqual(
    parseIssuedDocumentCanonicalContent("SIMPLE_PRESCRIPTION", prescription.canonical),
    prescription.normalized
  );

  // Campos desconhecidos, vazio e limite são rejeitados
  assert.equal(
    canonicalizeIssuedDocumentContent("SIMPLE_PRESCRIPTION", {
      items: [],
      guidance: "",
      extra: "x",
    }).code,
    "CONTENT_UNKNOWN_FIELD"
  );
  assert.equal(
    canonicalizeIssuedDocumentContent("SIMPLE_PRESCRIPTION", {
      items: [{ medication: "A", posology: "1x", extra: 1 }],
    }).code,
    "CONTENT_UNKNOWN_FIELD"
  );
  assert.equal(
    canonicalizeIssuedDocumentContent("SIMPLE_PRESCRIPTION", { items: [] }).code,
    "CONTENT_EMPTY"
  );
  assert.equal(
    canonicalizeIssuedDocumentContent("SIMPLE_PRESCRIPTION", {
      items: [{ medication: "A", posology: "" }],
    }).code,
    "CONTENT_FIELD_INVALID"
  );
  assert.equal(
    canonicalizeIssuedDocumentContent("SIMPLE_PRESCRIPTION", {
      items: Array.from({ length: 11 }, () => ({ medication: "A", posology: "1x" })),
    }).code,
    "CONTENT_FIELD_INVALID"
  );

  const certificate = canonicalizeIssuedDocumentContent("MEDICAL_CERTIFICATE", {
    bodyText: " Compareceu à consulta fictícia. ",
    leaveDays: "3",
  });
  assert.equal(certificate.ok, true);
  assert.equal(certificate.normalized.leaveDays, 3);
  assert.equal(
    canonicalizeIssuedDocumentContent("MEDICAL_CERTIFICATE", {
      bodyText: "Texto",
      leaveDays: 400,
    }).code,
    "CONTENT_FIELD_INVALID"
  );
  assert.equal(
    canonicalizeIssuedDocumentContent("MEDICAL_CERTIFICATE", {
      bodyText: "Texto",
      cid: "F32.0",
    }).code,
    "CONTENT_UNKNOWN_FIELD"
  );
  assert.equal(
    canonicalizeIssuedDocumentContent("MEDICAL_CERTIFICATE", { bodyText: "" }).code,
    "CONTENT_EMPTY"
  );

  const examRequest = canonicalizeIssuedDocumentContent("EXAM_REQUEST", {
    exams: [" Hemograma fictício ", "TSH fictício"],
    clinicalIndication: "Investigação fictícia.",
  });
  assert.equal(examRequest.ok, true);
  assert.deepEqual(examRequest.normalized.exams, ["Hemograma fictício", "TSH fictício"]);
  assert.equal(
    canonicalizeIssuedDocumentContent("EXAM_REQUEST", { exams: [] }).code,
    "CONTENT_EMPTY"
  );

  const report = canonicalizeIssuedDocumentContent("CLINICAL_REPORT", {
    addressee: "À equipe de psicoterapia",
    bodyText: "Relatório fictício.",
  });
  assert.equal(report.ok, true);

  // Canônico adulterado (ordem fora do esperado) não é aceito na leitura
  assert.equal(
    parseIssuedDocumentCanonicalContent(
      "CLINICAL_REPORT",
      '{"bodyText":"Relatório fictício.","addressee":"À equipe de psicoterapia"}'
    ),
    null
  );
  assert.equal(parseIssuedDocumentCanonicalContent("CLINICAL_REPORT", "null"), null);
  assert.equal(parseIssuedDocumentCanonicalContent("UNKNOWN_TYPE", report.canonical), null);
});

test("documento emitido: HTML A4 escapado, sem script e sem promessa de assinatura eletrônica", () => {
  const html = buildIssuedDocumentHtml({
    type: "SIMPLE_PRESCRIPTION",
    content: {
      items: [
        {
          medication: "Medicamento <script>alert(1)</script>",
          presentation: "",
          posology: "1 comprimido ao dia",
          quantity: "30 comprimidos",
        },
      ],
      guidance: "Retorno em 30 dias.",
    },
    issuedAt: "2026-12-18T12:00:00.000Z",
    patientName: "Paciente <b>Fictício</b>",
    professional: { displayName: "Dr. Douglas Vaz", titleLabel: "Psiquiatra" },
  });

  assert.match(html, /<!DOCTYPE html>/);
  assert.match(html, /@media print/);
  assert.match(html, /size: A4/);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.match(html, /&lt;b&gt;Fictício&lt;\/b&gt;/);
  assert.equal(/<script/i.test(html), false);
  assert.equal(/<link/i.test(html), false);
  assert.equal(/src=["']https?:/i.test(html), false);
  assert.equal(/href=["']https?:/i.test(html), false);
  assert.equal(/<script>|onerror=|onload=/i.test(html), false);
  assert.match(html, /Assinatura e carimbo do\(a\) médico\(a\)/);
  assert.ok(html.includes(ISSUED_DOCUMENT_PRINT_DISCLAIMER));
  assert.match(html, /não possui assinatura eletrônica/);

  // Dados institucionais em branco são omitidos — nada é inventado
  assert.equal(html.includes("CRM"), false);
  assert.equal(html.includes("RQE"), false);
  assert.equal(html.includes("Psiquiatra"), true);

  const withCrm = buildIssuedDocumentHtml({
    type: "MEDICAL_CERTIFICATE",
    content: { bodyText: "Comparecimento fictício.", leaveDays: 2 },
    issuedAt: "2026-12-18T12:00:00.000Z",
    patientName: "Paciente Fictício",
    professional: {
      displayName: "Dr. Douglas Vaz",
      titleLabel: "Psiquiatra",
      crm: "CRM-FICTÍCIO 0000",
      clinicAddress: "Endereço Fictício",
    },
  });
  assert.match(withCrm, /CRM-FICTÍCIO 0000/);
  assert.match(withCrm, /Endereço Fictício/);
  assert.match(withCrm, /Afastamento: 2 dias/);
  assert.match(withCrm, /data de emissão/i);

  const examHtml = buildIssuedDocumentHtml({
    type: "EXAM_REQUEST",
    content: { exams: ["Hemograma fictício"], clinicalIndication: "Indicação fictícia." },
    issuedAt: "2026-12-18T12:00:00.000Z",
    patientName: "Paciente Fictício",
  });
  assert.match(examHtml, /Hemograma fictício/);
  assert.match(examHtml, /Indicação clínica/);

  const reportHtml = buildIssuedDocumentHtml({
    type: "CLINICAL_REPORT",
    content: { addressee: "À equipe fictícia", bodyText: "Laudo fictício." },
    issuedAt: "2026-12-18T12:00:00.000Z",
    patientName: "Paciente Fictício",
  });
  assert.match(reportHtml, /Para:<\/strong> À equipe fictícia/);

  // Tipo inválido ou conteúdo inválido nunca geram documento
  assert.equal(
    buildIssuedDocumentHtml({ type: "CONTROLLED_C1", content: {}, issuedAt: "x", patientName: "y" }),
    ""
  );
  assert.equal(
    buildIssuedDocumentHtml({ type: "CLINICAL_REPORT", content: null, issuedAt: "x", patientName: "y" }),
    ""
  );

  assert.match(
    buildIssuedDocumentFilename("2026-12-18T12:00:00.000Z"),
    /^documento-emitido-2026-12-18\.html$/
  );
});

test("documento emitido: escopo exclusivo do médico e paciente apenas no próprio documento", () => {
  const doctor = { userId: "u-doctor", roles: [ROLES.DOCTOR, ROLES.ADMIN] };
  const adminOnly = { userId: "u-admin", roles: [ROLES.ADMIN] };
  const secretary = { userId: "u-secretary", roles: [ROLES.SECRETARY] };
  const patient = { userId: "u-patient", roles: [ROLES.PATIENT] };

  for (const actor of [doctor]) {
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_READ), true);
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_WRITE), true);
    assert.equal(canAccess(actor, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "u-patient" }), false);
  }
  for (const actor of [adminOnly, secretary, patient]) {
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_READ), false);
    assert.equal(canAccess(actor, PERMISSIONS.CLINICAL_WRITE), false);
  }
  assert.equal(
    canAccess(patient, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "u-patient" }),
    true
  );
  assert.equal(
    canAccess(patient, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "u-outro" }),
    false
  );
  assert.equal(canAccess(doctor, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "u-doctor" }), false);
  assert.equal(canAccess(secretary, PERMISSIONS.PATIENT_DOCUMENT, { patientUserId: "u-secretary" }), false);

  // Módulo de navegação próprio, exclusivo do médico responsável
  const issuedModule = PANEL_MODULES.find((mod) => mod.id === "issued-documents");
  assert.ok(issuedModule, "módulo issued-documents deve existir");
  assert.equal(issuedModule.href, "/painel/documentos-emitidos");
  assert.equal(issuedModule.group, "Atendimento");
  assert.equal(issuedModule.icon, "prescription");
  assert.equal(issuedModule.mobilePriority, null);
  assert.equal(issuedModule.implemented, true);
  assert.deepEqual(issuedModule.roles, [ROLES.DOCTOR]);

  const store = read(STORE);
  assert.match(store, /import "server-only";/);
  assert.match(store, /PERMISSIONS\.CLINICAL_READ/);
  assert.match(store, /PERMISSIONS\.CLINICAL_WRITE/);
  assert.match(store, /PERMISSIONS\.PATIENT_DOCUMENT/);
  assert.match(store, /resourceType: "IssuedClinicalDocument"/);
  assert.match(store, /field: "content"/);
});

test("domínio do documento emitido: cifrado, com integridade, step-up e auditoria sem texto clínico", () => {
  const store = read(STORE);
  assert.match(store, /buildClinicalEnvelopeAad/);
  assert.match(store, /resourceType: "IssuedClinicalDocument"/);
  assert.match(store, /encryptClinicalText\(/);
  assert.match(store, /decryptClinicalText\(/);
  assert.match(store, /sha256Hex\(canonical\) !== row\.contentSha256/);
  assert.match(store, /readClinicalEncryptionKey\(process\.env\)/);
  assert.match(store, /ENCRYPTION_UNAVAILABLE/);
  assert.match(store, /INTEGRITY_MISMATCH/);
  assert.match(store, /isClinicalStepUpFresh/);
  assert.match(store, /where: \{ id: cleanId, doctorId \}/);
  assert.match(store, /patient: \{ userId: actor\.userId \}/);
  assert.match(store, /action: "ISSUED_DOCUMENT_CREATED"/);
  assert.match(store, /action: "ISSUED_DOCUMENT_PRINTED"/);
  assert.match(store, /action: "ISSUED_DOCUMENT_DOWNLOADED"/);
  assert.match(store, /action: "ISSUED_DOCUMENT_DOWNLOAD_DENIED"/);
  // Emitido é imutável: nenhuma função de update/delete no domínio
  assert.equal(/issuedClinicalDocument\.update|issuedClinicalDocument\.delete/.test(store), false);
  // Nenhum conteúdo clínico em log
  assert.equal(/console\.(log|error|warn)/.test(store), false);
  // Metadado listado sem conteúdo
  assert.match(store, /DOCUMENT_DTO_SELECT = \{\s*id: true,\s*type: true,\s*createdAt: true,?\s*\}/);
  assert.equal(/contentCiphertext: true[\s\S]{0,400}DOCUMENT_DTO_SELECT/.test(store), false);
});

test("rotas do documento emitido: origem, rate limit, Zod estrito e cabeçalhos seguros", () => {
  const route = read(ROUTE);
  assert.match(route, /export const dynamic = "force-dynamic"/);
  assert.match(route, /validateCanonicalOrigin\(request\)/);
  assert.match(route, /readBoundedJson\(request, MAX_ISSUED_DOCUMENT_BODY_BYTES\)/);
  assert.match(route, /z\.record\(z\.unknown\(\)\)/);
  assert.match(route, /\.strict\(\)/);
  assert.match(route, /z\.enum\(ISSUED_DOCUMENT_TYPE_ORDER\)/);
  assert.match(route, /enforceClinicalRateLimit\(\s*"clinical:issued-document-create"/);
  assert.match(route, /enforceClinicalRateLimit\(\s*"clinical:issued-document-list"/);
  assert.match(route, /requireClinicalActor\(request, "write"\)/);
  assert.match(route, /requireClinicalActor\(request, "read"\)/);
  assert.equal(/z\.string\(\)\.uuid\(\)\s*,\s*\n?\s*doctorId/.test(route), false, "médico não é campo do corpo");
  assert.equal(/dangerouslySetInnerHTML/.test(route), false);

  const printRoute = read(PRINT_ROUTE);
  assert.match(printRoute, /requireClinicalActor\(request, "read"\)/);
  assert.match(printRoute, /enforceClinicalRateLimit\("clinical:issued-document-print"/);
  assert.match(printRoute, /"Content-Type": "text\/html; charset=utf-8"/);
  assert.match(printRoute, /inline; filename=/);
  assert.match(printRoute, /"X-Content-Type-Options": "nosniff"/);
  assert.match(printRoute, /"Cache-Control": "private, no-store"/);

  const patientRoute = read(PATIENT_ROUTE);
  assert.match(patientRoute, /getVerifiedActor\(request\.headers\)/);
  assert.match(patientRoute, /listOwnIssuedDocuments\(actor\)/);
  assert.match(patientRoute, /Cache-Control": "no-store"/);
  assert.equal(/patientId/.test(patientRoute), false, "titular vem da sessão");
  assert.equal(/storageKey/.test(patientRoute), false);

  const downloadRoute = read(PATIENT_DOWNLOAD_ROUTE);
  assert.match(downloadRoute, /getVerifiedActor\(request\.headers\)/);
  assert.match(downloadRoute, /openOwnIssuedDocumentForDownload\(actor, id\)/);
  assert.match(downloadRoute, /attachment; filename=/);
  assert.match(downloadRoute, /"X-Content-Type-Options": "nosniff"/);
  assert.match(downloadRoute, /"Cache-Control": "private, no-store"/);

  const clinicalRoute = read(CLINICAL_ROUTE);
  assert.match(clinicalRoute, /export function clinicalIssuedDocumentErrorResponse/);
  assert.match(clinicalRoute, /case "STEP_UP_REQUIRED":/);
  assert.match(clinicalRoute, /case "INTEGRITY_MISMATCH":/);
  assert.match(clinicalRoute, /case "ENCRYPTION_UNAVAILABLE":/);
  assert.equal(/stack|SQLSTATE|prisma\./i.test(clinicalRoute.split("clinicalIssuedDocumentErrorResponse")[1]), false);
});

test("UI do documento emitido: módulo próprio, atalhos e estados acessíveis", () => {
  const component = read(COMPONENT);
  assert.match(component, /"use client";/);
  assert.match(component, /fetch\("\/api\/clinical\/issued-documents", \{/);
  assert.match(component, /\/api\/clinical\/issued-documents\/\$\{documentId\}\/print/);
  assert.match(component, /STEP_UP_REQUIRED/);
  assert.match(component, /ClinicalStepUpForm/);
  assert.match(component, /id="doc-emitido-tipo"/);
  assert.match(component, /role="alert"/);
  assert.match(component, /role="status"/);
  assert.match(component, /aria-busy=/);
  assert.match(component, /Abrir para impressão/);
  assert.match(component, /não realiza assinatura eletrônica/);
  assert.match(component, /appointmentId/);
  assert.equal(/useId\(/.test(component), false, "IDs estáticos evitam divergência de hidratação");
  assert.equal(/dangerouslySetInnerHTML/.test(component), false);

  const page = read(PAGE);
  assert.match(page, /requirePermissionPage\(PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(page, /listIssuedDocumentsForPatient\(actor/);
  assert.match(page, /getClinicalAppointmentOption\(actor/);
  assert.match(page, /<PatientPicker/);
  assert.match(page, /action="\/painel\/documentos-emitidos"/);
  assert.match(page, /submitLabel="Ver documentos do paciente"/);
  assert.match(page, /<IssuedDocumentWorkspace/);
  assert.match(page, /appointmentId=\{selectedAppointment\?\.id \?\? null\}/);
  assert.equal(/dangerouslySetInnerHTML/.test(page), false);
  assert.match(read(PAGE_LOADING), /PanelLoadingSkeleton/);

  // Prontuários mantém apenas o cartão/atalho para o módulo próprio
  const prontuarios = read(PRONTUARIOS_PAGE);
  assert.match(prontuarios, /Emitir documento para este paciente/);
  assert.match(prontuarios, /\/painel\/documentos-emitidos\?paciente=/);
  assert.equal(/<IssuedDocumentWorkspace/.test(prontuarios), false);
  assert.equal(/listIssuedDocumentsForPatient/.test(prontuarios), false);

  // Atalho “Emitir documento” no painel da consulta da Agenda (só DOCTOR)
  const drawer = read(AGENDA_DRAWER);
  assert.match(drawer, /Emitir documento/);
  assert.match(drawer, /\/painel\/documentos-emitidos\?paciente=/);
  assert.match(drawer, /issuedDocumentHref/);
  assert.match(drawer, /canOpenClinicalRecord && \([\s\S]{0,400}issuedDocumentHref/);
  assert.equal(/dangerouslySetInnerHTML/.test(drawer), false);

  const patientWorkspace = read(PATIENT_WORKSPACE);
  assert.match(patientWorkspace, /Documentos emitidos pelo consultório/);
  assert.match(patientWorkspace, /\/api\/paciente\/issued-documents\/\$\{item\.id\}\/download/);
  assert.match(patientWorkspace, /initialIssuedItems/);
  assert.equal(/dangerouslySetInnerHTML/.test(patientWorkspace), false);
  assert.equal(/storageKey/.test(patientWorkspace), false);

  const patientPage = read(PATIENT_PAGE);
  assert.match(patientPage, /listOwnIssuedDocuments\(actor\)/);
  assert.match(patientPage, /initialIssuedItems=/);
  assert.equal(/patientId/.test(patientPage), false, "titular vem da sessão");
});

test("persistência do documento emitido: migration aditiva, checks e inspeção de schema", () => {
  const schema = read("prisma/schema.prisma");
  assert.match(schema, /enum IssuedClinicalDocumentType \{/);
  assert.match(schema, /model IssuedClinicalDocument \{/);
  assert.match(schema, /contentCiphertext String/);
  assert.match(schema, /contentSha256\s+String/);
  assert.match(schema, /type\s+IssuedClinicalDocumentType/);
  assert.match(schema, /issuedDocuments\s+IssuedClinicalDocument\[\]/);

  const migration = read(MIGRATION);
  assert.match(migration, /CREATE TYPE "IssuedClinicalDocumentType" AS ENUM/);
  assert.match(migration, /CREATE TABLE "IssuedClinicalDocument"/);
  assert.match(migration, /IssuedClinicalDocument_sha256_format_chk/);
  assert.match(migration, /IssuedClinicalDocument_key_version_positive_chk/);
  assert.match(migration, /ON DELETE RESTRICT/);
  assert.match(migration, /ON DELETE SET NULL/);
  assert.equal(/DROP |TRUNCATE|DELETE FROM|ALTER COLUMN/i.test(migration), false, "migration aditiva");

  // O cofre privado não foi alterado: continua sem aceitar HTML
  const vaultMigration = read(
    "prisma/migrations/20261217190000_add_private_document/migration.sql"
  );
  assert.match(vaultMigration, /PrivateDocument_mime_allowed_chk/);
  assert.equal(/text\/html/.test(migration), false);

  const inspect = read("scripts/inspect-schema.mjs");
  assert.match(inspect, /"IssuedClinicalDocument",/);
  assert.match(inspect, /"IssuedClinicalDocumentType",/);
  assert.match(inspect, /"IssuedClinicalDocument_sha256_format_chk",/);
  assert.match(inspect, /"IssuedClinicalDocument_key_version_positive_chk",/);
});

test("documentação registra a Fase 6B imprimível e a nova contagem de rotas", () => {
  const routes = read("docs/ROUTES.md");
  assert.match(routes, /\/api\/clinical\/issued-documents/);
  assert.match(routes, /\/api\/clinical\/issued-documents\/\[id\]\/print/);
  assert.match(routes, /\/api\/paciente\/issued-documents/);
  assert.match(routes, /\/api\/paciente\/issued-documents\/\[id\]\/download/);
  assert.match(routes, /27 páginas e 44 route handlers/);
  assert.match(routes, /76 entradas nesta tabela/);
  assert.equal(routes.includes("25 páginas e 43 route handlers"), false);
  assert.match(routes, /\/painel\/documentos-emitidos/);

  assert.match(read("docs/PERMISSIONS.md"), /Documentos clínicos emitidos para impressão/);
  assert.match(read("docs/PRIVACY.md"), /quarta nota \(documentos emitidos para impressão/);
  assert.match(read("docs/DATABASE.md"), /IssuedClinicalDocument/);
  assert.match(read("docs/SECURITY.md"), /ISSUED_DOCUMENT_CREATED/);
  assert.match(read("docs/ARCHITECTURE.md"), /issued-documents-store/);
  assert.match(read("docs/UX_NAVIGATION.md"), /Documentos emitidos para impressão/);
  assert.match(read("docs/DECISIONS.md"), /Fase 6B imprimível \(primeira fatia\)/);
  assert.match(read("src/app/privacidade/page.tsx"), /Documentos emitidos para impressão/);
});



