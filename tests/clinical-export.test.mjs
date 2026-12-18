import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PANEL_MODULES } from "../src/modules/account/panel-access.mjs";
import {
  buildPatientRecordExportHtml,
  buildRecordExportFilename,
  escapeHtml,
  formatRecordExportBytes,
  RECORD_EXPORT_EMBED_MAX_DOCUMENTS,
  RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES,
  RECORD_EXPORT_EMBED_SKIP_LABELS,
} from "../src/modules/clinical/record-export-format.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function read(relativePath) {
  return fs.readFileSync(path.join(ROOT, relativePath), "utf8");
}

function stripComments(source) {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

const FORMAT = "src/modules/clinical/record-export-format.mjs";
const STORE = "src/modules/clinical/record-export.ts";
const ROUTE = "src/app/api/clinical/patients/[patientId]/export/route.ts";
const COMPONENT = "src/components/clinical/record-export-button.tsx";
const LIST_PAGE = "src/app/painel/prontuarios/(lista)/page.tsx";
const ROUTE_HELPER = "src/server/http/clinical-route.ts";
const DOC_ROUTES = "docs/ROUTES.md";
const DOC_SECURITY = "docs/SECURITY.md";
const DOC_PERMISSIONS = "docs/PERMISSIONS.md";
const DOC_PRIVACY = "docs/PRIVACY.md";
const DOC_DECISIONS = "docs/DECISIONS.md";
const DOC_UX = "docs/UX_NAVIGATION.md";

function sampleInput() {
  return {
    patientName: "Paciente Fictício <script>alert(1)</script>",
    doctorName: "Dr. Douglas Vaz",
    generatedAt: "2026-12-18T12:00:00.000Z",
    summary: {
      version: 2,
      updatedAt: "2026-12-18T11:00:00.000Z",
      content: { alergias: "Alergia fictícia <b>dipirona</b>" },
    },
    encounters: [
      {
        id: "enc-1",
        status: "FINALIZED",
        version: 3,
        createdAt: "2026-12-17T10:00:00.000Z",
        finalizedAt: "2026-12-17T11:00:00.000Z",
        appointmentStartsAt: "2026-12-17T13:00:00.000Z",
        contentSha256: "a".repeat(64),
        content: {
          anamnese: "Anamnese fictícia & evolução estável.",
          exameEstadoMental: "Exame fictício do estado mental.",
          hipotesesDiagnosticas: "Hipótese fictícia em investigação.",
        },
        addendums: [
          { id: "add-1", createdAt: "2026-12-18T09:00:00.000Z", text: "Adendo fictício." },
        ],
        storageKey: "private-documents/segredo-nao-pode-vazar",
      },
      {
        id: "enc-2",
        status: "IN_PROGRESS",
        version: 1,
        createdAt: "2026-12-16T10:00:00.000Z",
        finalizedAt: null,
        appointmentStartsAt: null,
        contentSha256: null,
        content: { conduta: "Conduta fictícia em rascunho." },
        addendums: [],
      },
    ],
    documents: [
      {
        kind: "EXAM_UPLOAD",
        mimeType: "application/pdf",
        sizeBytes: 2048,
        createdAt: "2026-12-18T08:00:00.000Z",
        storageKey: "private-documents/outro-segredo",
        originalFileName: "exame-real-do-paciente.pdf",
        embed: { mimeType: "application/pdf", base64: "JVBERi0xLjcgZmljdMOtY2lv" },
      },
      {
        kind: "ISSUED_DOCUMENT",
        mimeType: "image/png",
        sizeBytes: 1024,
        createdAt: "2026-12-18T09:00:00.000Z",
        embed: { mimeType: "image/png", base64: "iVBORw0KGgoAAAANSUhEUg==" },
      },
      {
        kind: "EXAM_UPLOAD",
        mimeType: "application/pdf",
        sizeBytes: 4 * 1024 * 1024,
        createdAt: "2026-12-18T10:00:00.000Z",
        embedSkippedReason: "SIZE_LIMIT",
      },
      {
        kind: "EXAM_UPLOAD",
        mimeType: "application/pdf",
        sizeBytes: 4096,
        createdAt: "2026-12-18T11:00:00.000Z",
        embedSkippedReason: "STORAGE_UNAVAILABLE",
      },
    ],
  };
}

test("cópia integral: HTML autocontido, escapado, sem storageKey e determinístico", () => {
  assert.equal(escapeHtml("a & b < c > d \" e ' f"), "a &amp; b &lt; c &gt; d &quot; e &#39; f");
  assert.equal(escapeHtml(null), "");
  assert.equal(escapeHtml(42), "42");

  const html = buildPatientRecordExportHtml(sampleInput());

  // Documento autocontido e imprimível, sem recursos externos
  assert.match(html, /^<!doctype html>/);
  assert.match(html, /<html lang="pt-BR">/);
  assert.match(html, /<meta charset="utf-8" \/>/);
  assert.match(html, /<meta name="robots" content="noindex, nofollow" \/>/);
  assert.equal(/<script/i.test(html), false, "a cópia nunca embute script");
  assert.equal(/<link\b/i.test(html), false, "a cópia não carrega recursos externos");

  // Seções obrigatórias da cópia integral
  assert.match(html, /Resumo clínico longitudinal/);
  assert.match(html, /Prontuários/);
  assert.match(html, /Documentos privados do paciente/);
  assert.match(html, /Adendos/);
  assert.match(html, /Alergias medicamentosas/);
  assert.match(html, /Anamnese e evolução longitudinal/);
  assert.match(html, /Exame do Estado Mental \(EEM\)/);
  assert.match(html, /Hipóteses diagnósticas/);
  assert.match(html, /Conduta e plano terapêutico/);
  assert.match(html, /Adendo fictício\./);

  // Todo texto clínico é escapado: nada de HTML arbitrário
  assert.equal(html.includes("<script>alert(1)</script>"), false);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.equal(html.includes("<b>dipirona</b>"), false);
  assert.match(html, /&lt;b&gt;dipirona&lt;\/b&gt;/);
  assert.match(html, /Anamnese fictícia &amp; evolução estável\./);

  // Nunca expõe segredo de storage nem nome original de arquivo
  assert.equal(html.includes("segredo"), false);
  assert.equal(html.includes("private-documents/"), false);
  assert.equal(html.includes("exame-real-do-paciente"), false);

  // Documentos privados: metadados sempre e conteúdo embutido como data: URI
  assert.equal(RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES, 3 * 1024 * 1024);
  assert.equal(RECORD_EXPORT_EMBED_MAX_DOCUMENTS, 20);
  assert.match(html, /Arquivos embutidos nesta cópia/);
  assert.match(html, /Embutida nesta cópia/);
  assert.equal(
    html.includes(RECORD_EXPORT_EMBED_SKIP_LABELS.SIZE_LIMIT),
    true,
    "documento acima do orçamento declara o motivo"
  );
  assert.equal(html.includes(RECORD_EXPORT_EMBED_SKIP_LABELS.STORAGE_UNAVAILABLE), true);
  assert.match(
    html,
    /<a class="attachment-link" href="data:application\/pdf;base64,JVBERi0xLjcgZmljdMOtY2lv" download="documento-01\.pdf">Baixar documento 01 \(PDF\)<\/a>/
  );
  assert.match(html, /<img class="attachment-image" src="data:image\/png;base64,iVBORw0KGgoAAAANSUhEUg=="/);
  assert.match(html, /alt="Documento 02 — imagem PNG registrada em /);
  assert.match(html, /Documento 01 — PDF \(/);
  // O anexo embutido não usa recurso externo nem script
  assert.equal(/<script/i.test(html), false);
  assert.equal(/<link\b/i.test(html), false);
  assert.equal(/https?:\/\//i.test(html), false);

  // Base64 fora do alfabeto e tipo fora da allowlist nunca entram no HTML
  const tampered = sampleInput();
  tampered.documents = [
    {
      kind: "EXAM_UPLOAD",
      mimeType: "image/png",
      sizeBytes: 10,
      createdAt: "2026-12-18T08:00:00.000Z",
      embed: { mimeType: "image/png", base64: 'AAAA" onerror="alerta(1)' },
    },
    {
      kind: "EXAM_UPLOAD",
      mimeType: "text/html",
      sizeBytes: 10,
      createdAt: "2026-12-18T09:00:00.000Z",
      embed: { mimeType: "text/html", base64: "PGh0bWw+ZmljdMOtY2lvPC9odG1sPg==" },
    },
  ];
  const tamperedHtml = buildPatientRecordExportHtml(tampered);
  assert.equal(tamperedHtml.includes("data:image/png"), false);
  assert.equal(tamperedHtml.includes("data:text/html"), false);
  assert.equal(tamperedHtml.includes("onerror"), false);
  assert.equal(tamperedHtml.includes("alerta(1)"), false);
  assert.match(tamperedHtml, /Somente metadados/);

  // Status e metadados
  assert.match(html, /Finalizado \(imutável\)/);
  assert.match(html, /Rascunho/);
  assert.match(html, /SHA-256 do conteúdo canônico: a{64}/);

  // Determinístico: mesma entrada → mesmo HTML; ordem das listas não altera a saída
  const reordered = sampleInput();
  reordered.encounters = [...reordered.encounters].reverse();
  assert.equal(buildPatientRecordExportHtml(reordered), html);

  // Estados vazios explícitos
  const empty = buildPatientRecordExportHtml({});
  assert.match(empty, /Nenhum resumo clínico registrado para este paciente\./);
  assert.match(empty, /Nenhum prontuário registrado para este paciente\./);
  assert.match(empty, /Nenhum documento privado registrado para este paciente\./);

  // Nome de arquivo ASCII, sem PII, com data em America/Sao_Paulo
  assert.equal(
    buildRecordExportFilename("2026-12-18T02:00:00.000Z"),
    "copia-integral-prontuario-2026-12-17.html"
  );
  assert.equal(
    buildRecordExportFilename("2026-12-18T12:00:00.000Z"),
    "copia-integral-prontuario-2026-12-18.html"
  );
  assert.match(
    buildRecordExportFilename(new Date().toISOString()),
    /^copia-integral-prontuario-\d{4}-\d{2}-\d{2}\.html$/
  );

  assert.equal(formatRecordExportBytes(512), "512 bytes");
  assert.equal(formatRecordExportBytes(2048), "2 KB");
  assert.equal(formatRecordExportBytes(2 * 1024 * 1024), "2,0 MB");

  // O módulo puro não toca rede, banco, env ou log
  const format = read(FORMAT);
  assert.equal(/process\.env|console\.|fetch\(|prisma/i.test(format), false);
});

test("domínio da cópia integral: DOCTOR exclusivo, sessão fresca, falha fechado e auditoria sem PII", () => {
  const store = read(STORE);
  const code = stripComments(store);

  assert.match(store, /import "server-only";/);
  assert.match(store, /canAccess\(actor, PERMISSIONS\.CLINICAL_READ\)/);
  assert.match(store, /if \(!isClinicalReader\(actor\)\) return \{ ok: false, code: "FORBIDDEN" \};/);
  assert.match(store, /isClinicalStepUpFresh\(session\?\.clinicalStepUpAt \?\? null\)/);
  assert.match(store, /if \(!\(await hasFreshClinicalStepUp\(actor\)\)\) return \{ ok: false, code: "STEP_UP_REQUIRED" \};/);
  assert.match(store, /readClinicalEncryptionKey\(process\.env\)/);
  assert.match(store, /if \(!keyRing\) return \{ ok: false, code: "ENCRYPTION_UNAVAILABLE" \};/);
  assert.match(store, /sha256Hex\(canonical\) !== row\.contentSha256\) return null;/);
  assert.match(store, /sha256Hex\(text\) !== item\.contentSha256\) return null;/);
  assert.match(store, /return \{ ok: false, code: "INTEGRITY_MISMATCH" \};/);

  // Médico derivado da sessão; paciente conferido no banco e prontuários do próprio médico
  assert.match(store, /where: \{ userId: actor\.userId \}/);
  assert.match(store, /where: \{ patientId: patient\.id, doctorId: doctor\.id \}/);
  assert.match(store, /Promise\.all\(\[/);

  // Auditoria mínima, sem texto clínico, PII, IP ou payload
  const auditCall = store.slice(store.lastIndexOf("recordAuditEvent"));
  assert.match(auditCall, /action: "PATIENT_RECORD_EXPORTED"/);
  assert.match(auditCall, /source: "CLINICAL_EXPORT_API"/);
  assert.match(auditCall, /resourceType: "Patient"/);
  assert.match(auditCall, /resourceId: patient\.id/);
  assert.equal(
    /userAgent|user-agent|ipAddress|rawBody|contentCiphertext|content:|text:|message:|e-?mail/i.test(
      auditCall
    ),
    false
  );

  // Seleção mínima: sem nome original de arquivo, sem log e sem include amplo
  assert.equal(code.includes("originalFileName"), false);
  assert.equal(/console\./.test(code), false);
  assert.equal(/\binclude:/.test(code), false);

  // Documentos embutidos: lê o cofre pelo storageKey (nunca renderizado), confere SHA-256 e
  // tipo detectado, aplica orçamento e mantém a leitura sequencial
  assert.match(store, /import \{ readPrivateObject \} from "@\/providers\/storage\/private-storage"/);
  assert.match(store, /RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES/);
  assert.match(store, /RECORD_EXPORT_EMBED_MAX_DOCUMENTS/);
  assert.match(store, /await readPrivateObject\(row\.storageKey\)/);
  assert.match(store, /sha256HexBytes\(read\.bytes\) !== row\.sha256/);
  assert.match(store, /detectPrivateDocumentMimeType\(read\.bytes\)/);
  assert.match(store, /for \(const row of rows\)/);
  assert.match(store, /base64: Buffer\.from\(read\.bytes\)\.toString\("base64"\)/);
  // `storageKey` só aparece na projeção do banco e na chamada de leitura do cofre
  const storageKeyUsages = code.split("storageKey").length - 1;
  assert.equal(storageKeyUsages, 3);
  // O que vai para o HTML e para a auditoria nunca carrega storageKey nem base64
  const htmlCall = store.slice(store.indexOf("buildPatientRecordExportHtml({"));
  assert.equal(/storageKey|base64|sha256\b/.test(htmlCall.slice(0, 400)), false);
  assert.equal(/storageKey|base64/i.test(auditCall), false);
});

test("rota da cópia integral: sessão, UUID, rate limit, anexo HTML e erros estáveis", () => {
  const route = read(ROUTE);
  const helper = read(ROUTE_HELPER);

  assert.match(route, /export const dynamic = "force-dynamic";/);
  assert.match(route, /requireClinicalActor\(request, "read"\)/);
  assert.match(route, /z\.string\(\)\.uuid\(\)/);
  assert.match(route, /enforceClinicalRateLimit\("clinical:patient-export", auth\.actor, 10\)/);
  assert.match(route, /buildPatientRecordExport\(auth\.actor, \{ patientId: rawPatientId \}\)/);
  assert.match(route, /clinicalExportErrorResponse\(res\.code\)/);
  assert.match(route, /"Content-Type": "text\/html; charset=utf-8"/);
  assert.match(route, /Content-Disposition/);
  assert.match(route, /attachment; filename=/);
  assert.match(route, /"X-Content-Type-Options": "nosniff"/);
  assert.match(route, /"Cache-Control": "private, no-store"/);
  assert.equal(/console\./.test(route), false);

  // Tradução de erros no helper compartilhado das rotas clínicas
  assert.match(helper, /export function clinicalExportErrorResponse/);
  assert.match(helper, /error: "STEP_UP_REQUIRED"[\s\S]{0,160}?403/);
  assert.match(helper, /error: "INTEGRITY_MISMATCH"[\s\S]{0,220}?409/);
  assert.match(helper, /error: "ENCRYPTION_UNAVAILABLE"[\s\S]{0,160}?503/);
  assert.match(helper, /error: "PATIENT_NOT_FOUND"[\s\S]{0,120}?404/);
});

test("UI da cópia integral: seção com step-up, download autenticado e nenhum item de menu novo", () => {
  const component = read(COMPONENT);
  const page = read(LIST_PAGE);

  assert.match(component, /"use client";/);
  assert.match(component, /fetch\(`\/api\/clinical\/patients\/\$\{patientId\}\/export`/);
  assert.match(component, /cache: "no-store"/);
  assert.match(component, /data\?\.error === "STEP_UP_REQUIRED"/);
  assert.match(component, /<ClinicalStepUpForm/);
  assert.match(component, /submitLabel="Confirmar e baixar cópia"/);
  assert.match(component, /content-disposition/);
  assert.match(component, /link\.download = filename;/);
  assert.match(component, /aria-busy=\{state === "busy"\}/);
  assert.match(component, /role="alert"/);
  assert.match(component, /role="status"/);
  assert.equal(/dangerouslySetInnerHTML/.test(component), false);

  // A seção só aparece com paciente selecionado e não cria item de menu
  assert.match(
    page,
    /import \{ RecordExportButton \} from "@\/components\/clinical\/record-export-button"/
  );
  assert.match(
    page,
    /\{selectedPatient && \(\s*<RecordExportButton patientId=\{selectedPatient\.id\} patientName=\{selectedPatient\.name\} \/>/
  );
  assert.equal(
    PANEL_MODULES.some((mod) => String(mod.href).includes("export")),
    false
  );
  assert.equal(
    PANEL_MODULES.some((mod) => mod.id === "export"),
    false
  );
});

test("documentação registra a cópia integral e corrige a contagem de rotas", () => {
  const routes = read(DOC_ROUTES);
  assert.match(routes, /\/api\/clinical\/patients\/\[patientId\]\/export/);
  assert.match(routes, /25 páginas e 43 route handlers/);
  assert.equal(routes.includes("34 route handlers"), false);

  assert.match(read(DOC_SECURITY), /PATIENT_RECORD_EXPORTED/);
  assert.match(read(DOC_PERMISSIONS), /cópia integral/i);
  assert.match(read(DOC_PRIVACY), /cópia integral/i);
  assert.match(read(DOC_DECISIONS), /Cópia integral do prontuário/);
  assert.match(read(DOC_UX), /Cópia integral do prontuário/);
});
