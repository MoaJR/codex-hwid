/**
 * Documento clínico emitido para impressão (Fase 6B), em módulo puro.
 *
 * Recebe apenas conteúdo já validado/canonizado e dados do professional/patient
 * resolvidos no servidor, e devolve um HTML A4 autocontido (sem `<script>`, sem
 * `<link>` e sem recurso externo) que o médico imprime pelo próprio navegador.
 *
 * Regras:
 * - Todo texto clínico é escapado com `escapeHtml`; nada de HTML arbitrário.
 * - A saída nunca afirma assinatura ou validade eletrônica: o rodapé declara que o
 *   documento é impresso para assinatura e carimbo físicos do médico responsável.
 * - Dados institucionais (título, CRM, RQE, contato, endereço) são omitidos quando
 *   não configurados — nada é inventado.
 * - Datas são apresentadas em `America/Sao_Paulo`.
 */

import {
  dateKeyInSaoPaulo,
  escapeHtml,
  formatRecordExportDateTimeSp,
} from "./record-export-format.mjs";

import {
  ISSUED_DOCUMENT_TYPE_LABELS,
  ISSUED_DOCUMENT_TYPES,
  isIssuedDocumentType,
} from "./issued-document-content.mjs";

export const ISSUED_DOCUMENT_PRINT_DISCLAIMER =
  "Documento impresso para assinatura e carimbo físicos do médico responsável. Este arquivo não possui assinatura eletrônica e não substitui o documento físico assinado.";

/**
 * Nome de arquivo ASCII e sem PII (`documento-emitido-AAAA-MM-DD.html`).
 * @param {unknown} issuedAt
 * @returns {string}
 */
export function buildIssuedDocumentFilename(issuedAt) {
  return `documento-emitido-${dateKeyInSaoPaulo(issuedAt)}.html`;
}

function paragraphs(text) {
  const value = typeof text === "string" ? text : "";
  const lines = value
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) return "";
  return lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("");
}

function professionalLine(professional) {
  const parts = [];
  if (professional.displayName) parts.push(escapeHtml(professional.displayName));
  if (professional.titleLabel) parts.push(escapeHtml(professional.titleLabel));
  if (professional.crm) parts.push(`CRM ${escapeHtml(professional.crm)}`);
  if (professional.rqe) parts.push(`RQE ${escapeHtml(professional.rqe)}`);
  return parts.join(" · ");
}

function clinicLine(professional) {
  const parts = [];
  if (professional.clinicAddress) parts.push(escapeHtml(professional.clinicAddress));
  if (professional.contactPhone) parts.push(escapeHtml(professional.contactPhone));
  if (professional.contactEmail) parts.push(escapeHtml(professional.contactEmail));
  return parts.join(" · ");
}

function buildPrescriptionHtml(content) {
  const items = Array.isArray(content.items) ? content.items : [];
  const rows = items
    .map((item) => {
      const name = escapeHtml(item.medication ?? "");
      const presentation = item.presentation ? ` — ${escapeHtml(item.presentation)}` : "";
      const posology = escapeHtml(item.posology ?? "");
      const quantity = item.quantity ? ` · ${escapeHtml(item.quantity)}` : "";
      return `<li><strong>${name}</strong>${presentation}<br><span class="posology">${posology}${quantity}</span></li>`;
    })
    .join("");

  const guidance = content.guidance
    ? `<section class="block"><h2>Orientações</h2>${paragraphs(content.guidance)}</section>`
    : "";

  return `<section class="block"><h2>Itens prescritos</h2><ol class="items">${rows}</ol></section>${guidance}`;
}

function buildCertificateHtml(content) {
  const leave = Number.isInteger(content.leaveDays)
    ? `<p class="highlight">Afastamento: ${content.leaveDays} ${
        content.leaveDays === 1 ? "dia" : "dias"
      }</p>`
    : "";
  return `<section class="block">${paragraphs(content.bodyText)}${leave}</section>`;
}

function buildExamRequestHtml(content) {
  const exams = Array.isArray(content.exams) ? content.exams : [];
  const rows = exams.map((exam) => `<li>${escapeHtml(exam)}</li>`).join("");
  const indication = content.clinicalIndication
    ? `<section class="block"><h2>Indicação clínica</h2>${paragraphs(
        content.clinicalIndication
      )}</section>`
    : "";
  return `<section class="block"><h2>Exames solicitados</h2><ul class="exams">${rows}</ul></section>${indication}`;
}

function buildReportHtml(content) {
  const addressee = content.addressee
    ? `<p class="addressee"><strong>Para:</strong> ${escapeHtml(content.addressee)}</p>`
    : "";
  return `<section class="block">${addressee}${paragraphs(content.bodyText)}</section>`;
}

function buildBodyHtml(type, content) {
  switch (type) {
    case ISSUED_DOCUMENT_TYPES.SIMPLE_PRESCRIPTION:
      return buildPrescriptionHtml(content);
    case ISSUED_DOCUMENT_TYPES.MEDICAL_CERTIFICATE:
      return buildCertificateHtml(content);
    case ISSUED_DOCUMENT_TYPES.EXAM_REQUEST:
      return buildExamRequestHtml(content);
    case ISSUED_DOCUMENT_TYPES.CLINICAL_REPORT:
      return buildReportHtml(content);
    default:
      return "";
  }
}


const ISSUED_DOCUMENT_STYLES = `
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px 16px 40px;
      font-family: "DM Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
      font-size: 15px;
      line-height: 1.55;
      color: #10202b;
      background: #f2f2f2;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      border: 1px solid #d7e2ea;
      border-top: 6px solid #023859;
      border-radius: 12px;
      padding: 28px 28px 24px;
    }
    .eyebrow { margin: 0 0 6px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #0367a6; font-weight: 700; }
    h1 { margin: 0 0 6px; font-size: 22px; line-height: 1.25; color: #023859; }
    h2 { margin: 0 0 10px; font-size: 17px; color: #023859; }
    p { margin: 0 0 10px; }
    .professional, .clinic { margin: 0 0 4px; font-size: 13px; color: #3d5563; }
    .patient {
      margin: 20px 0;
      padding: 14px 16px;
      background: #f2f2f2;
      border-radius: 10px;
    }
    .patient p { margin: 0 0 6px; font-size: 14px; }
    .patient p:last-child { margin-bottom: 0; }
    .block { margin: 0 0 22px; }
    .block:last-child { margin-bottom: 0; }
    .items { margin: 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 12px; }
    .items li { min-width: 0; overflow-wrap: anywhere; }
    .posology { display: inline-block; margin-top: 2px; font-size: 14px; color: #3d5563; }
    .exams { margin: 0; padding-left: 1.25rem; display: flex; flex-direction: column; gap: 6px; }
    .exams li { min-width: 0; overflow-wrap: anywhere; }
    .addressee { font-size: 14px; color: #3d5563; }
    .highlight {
      display: inline-block;
      margin: 6px 0 0;
      padding: 6px 12px;
      border-radius: 999px;
      background: #eaf2f8;
      color: #023859;
      font-size: 14px;
      font-weight: 700;
    }
    footer { margin-top: 32px; }
    .signature {
      margin: 0 0 18px;
      padding-top: 44px;
      border-top: 1px solid #023859;
      max-width: 360px;
    }
    .signature p { margin: 0; font-size: 13px; color: #3d5563; }
    .signature .signature-name { font-weight: 700; color: #023859; }
    .notice {
      margin: 0;
      padding: 10px 12px;
      border-left: 4px solid #0367a6;
      background: #eaf2f8;
      font-size: 12px;
      color: #3d5563;
    }
    @page { size: A4; margin: 14mm; }
    @media print {
      body { background: #ffffff; padding: 0; font-size: 12pt; }
      .sheet { max-width: none; margin: 0; border: 0; border-radius: 0; padding: 0; }
      .patient { background: #ffffff; border: 1px solid #d7e2ea; }
      .block, .items li { break-inside: avoid; }
      footer { break-inside: avoid; }
    }
`;

/**
 * Monta o HTML imprimível do documento emitido.
 * Retorna string vazia quando o tipo é inválido ou o conteúdo não é um objeto —
 * o domínio trata isso como divergência de integridade.
 *
 * @param {{
 *   type: unknown,
 *   content: unknown,
 *   issuedAt: unknown,
 *   patientName: unknown,
 *   professional?: {
 *     displayName?: string,
 *     titleLabel?: string,
 *     crm?: string,
 *     rqe?: string,
 *     contactPhone?: string,
 *     contactEmail?: string,
 *     clinicAddress?: string
 *   }
 * }} input
 * @returns {string}
 */
export function buildIssuedDocumentHtml(input) {
  const type = input?.type;
  if (!isIssuedDocumentType(type)) return "";
  const content = input?.content;
  if (!content || typeof content !== "object" || Array.isArray(content)) return "";

  const rawProfessional =
    input?.professional && typeof input.professional === "object" ? input.professional : {};
  const professional = {
    displayName:
      typeof rawProfessional.displayName === "string" ? rawProfessional.displayName.trim() : "",
    titleLabel:
      typeof rawProfessional.titleLabel === "string" ? rawProfessional.titleLabel.trim() : "",
    crm: typeof rawProfessional.crm === "string" ? rawProfessional.crm.trim() : "",
    rqe: typeof rawProfessional.rqe === "string" ? rawProfessional.rqe.trim() : "",
    contactPhone:
      typeof rawProfessional.contactPhone === "string" ? rawProfessional.contactPhone.trim() : "",
    contactEmail:
      typeof rawProfessional.contactEmail === "string" ? rawProfessional.contactEmail.trim() : "",
    clinicAddress:
      typeof rawProfessional.clinicAddress === "string" ? rawProfessional.clinicAddress.trim() : "",
  };

  const typeLabel = ISSUED_DOCUMENT_TYPE_LABELS[type];
  const patientName =
    typeof input?.patientName === "string" && input.patientName.trim().length > 0
      ? input.patientName.trim()
      : "Paciente";
  const proLine = professionalLine(professional);
  const clinicLineText = clinicLine(professional);
  const signatureName = professional.crm
    ? `${escapeHtml(professional.displayName || "Médico responsável")} · CRM ${escapeHtml(
        professional.crm
      )}`
    : escapeHtml(professional.displayName || "Médico responsável");

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${escapeHtml(typeLabel)} — documento impresso</title>
<style>${ISSUED_DOCUMENT_STYLES}</style>
</head>
<body>
<div class="sheet">
  <header>
    <p class="eyebrow">Documento médico · ${escapeHtml(typeLabel)}</p>
    <h1>${escapeHtml(typeLabel)}</h1>
    ${proLine ? `<p class="professional">${proLine}</p>` : ""}
    ${clinicLineText ? `<p class="clinic">${clinicLineText}</p>` : ""}
  </header>
  <section class="patient" aria-label="Identificação do documento">
    <p><strong>Paciente:</strong> ${escapeHtml(patientName)}</p>
    <p><strong>Data de emissão:</strong> ${escapeHtml(
      formatRecordExportDateTimeSp(input?.issuedAt)
    )}</p>
  </section>
  <main>
${buildBodyHtml(type, content)}
  </main>
  <footer>
    <div class="signature">
      <p>Assinatura e carimbo do(a) médico(a)</p>
      <p class="signature-name">${signatureName}</p>
    </div>
    <p class="notice">${escapeHtml(ISSUED_DOCUMENT_PRINT_DISCLAIMER)}</p>
  </footer>
</div>
</body>
</html>
`;
}

