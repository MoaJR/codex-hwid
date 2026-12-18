/**
 * Cópia integral do prontuário (Fase 6A — PEP), em módulo puro.
 *
 * Recebe apenas dados já descriptografados pelo domínio server-only e devolve um
 * documento HTML autocontido (sem recursos externos), legível e imprimível — o médico
 * gera o PDF pelo próprio navegador, sem dependência nova.
 *
 * Regras:
 * - Todo texto clínico vindo do banco é escapado (`escapeHtml`); nada de HTML arbitrário.
 * - A saída é determinística: ordem fixa de campos, blocos e listas (nomes de arquivo e
 *   hash não entram no HTML fora do próprio conteúdo).
 * - Nunca aceita nem imprime `storageKey`, nome original de arquivo, contato, e-mail ou
 *   telefone: a cópia reúne o resumo clínico, os prontuários com adendos, os metadados
 *   dos documentos privados e — quando o domínio entregar — o conteúdo dos arquivos
 *   embutido como `data:` URI (imagens em `<img>`, PDFs em link de download offline),
 *   sempre dentro do orçamento de bytes definido aqui.
 * - Datas são apresentadas em `America/Sao_Paulo`, com fallback determinístico de
 *   deslocamento `-03:00` quando o ambiente não tiver dados de fuso disponíveis.
 */

export const RECORD_EXPORT_ENCOUNTER_FIELD_LABELS = Object.freeze({
  anamnese: "Anamnese e evolução longitudinal",
  exameEstadoMental: "Exame do Estado Mental (EEM)",
  hipotesesDiagnosticas: "Hipóteses diagnósticas",
  conduta: "Conduta e plano terapêutico",
});

export const RECORD_EXPORT_SUMMARY_FIELD_LABELS = Object.freeze({
  alergias: "Alergias medicamentosas",
  comorbidades: "Comorbidades clínicas",
  medicacoesContinuas: "Medicações contínuas em uso",
  alertasClinicos: "Alertas clínicos",
});

export const RECORD_EXPORT_DOCUMENT_KIND_LABELS = Object.freeze({
  EXAM_UPLOAD: "Enviado pelo paciente",
  ISSUED_DOCUMENT: "Emitido pelo consultório",
});

export const RECORD_EXPORT_MIME_LABELS = Object.freeze({
  "application/pdf": "PDF",
  "image/jpeg": "JPEG",
  "image/png": "PNG",
});

/**
 * Tipos de arquivo que a cópia sabe embutir (mesma allowlist do cofre privado).
 * Qualquer outro tipo permanece somente como metadado.
 */
export const RECORD_EXPORT_EMBEDDABLE_MIME_TYPES = Object.freeze([
  "application/pdf",
  "image/jpeg",
  "image/png",
]);

/**
 * Orçamento total de bytes crus embutidos na cópia (3 MiB). O base64 cresce ~33%,
 * então o HTML final fica abaixo do limite de resposta de funções serverless e o
 * arquivo continua abrindo com folga no navegador. Documentos acima do orçamento
 * permanecem listados apenas com metadados.
 */
export const RECORD_EXPORT_EMBED_MAX_TOTAL_BYTES = 3 * 1024 * 1024;

/** Número máximo de documentos com conteúdo embutido em uma mesma cópia. */
export const RECORD_EXPORT_EMBED_MAX_DOCUMENTS = 20;

export const RECORD_EXPORT_EMBED_SKIP_LABELS = Object.freeze({
  SIZE_LIMIT: "Somente metadados (limite de tamanho da cópia)",
  DOCUMENT_LIMIT: "Somente metadados (limite de documentos embutidos)",
  STORAGE_UNAVAILABLE: "Conteúdo indisponível no cofre",
});

const RECORD_EXPORT_EMBED_STATUS_LABELS = Object.freeze({
  EMBEDDED: "Embutida nesta cópia",
  METADATA_ONLY: "Somente metadados",
});

const RECORD_EXPORT_STATUS_LABELS = Object.freeze({
  IN_PROGRESS: "Rascunho",
  FINALIZED: "Finalizado (imutável)",
});

const SAO_PAULO_TIMEZONE = "America/Sao_Paulo";
const SAO_PAULO_FALLBACK_OFFSET_MS = 3 * 60 * 60 * 1000;

/**
 * Escapa qualquer valor para interpolação segura em HTML (texto e atributos).
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  const text = value === undefined || value === null ? "" : String(value);
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function toValidDate(value) {
  if (typeof value !== "string" || value.length === 0) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Data `AAAA-MM-DD` em `America/Sao_Paulo` — usada em nome de arquivo sem PII.
 * @param {unknown} iso
 * @returns {string}
 */
export function dateKeyInSaoPaulo(iso) {
  const date = toValidDate(typeof iso === "string" ? iso : new Date(iso ?? Date.now()).toISOString());
  if (!date) {
    const fallback = new Date(Date.now() - SAO_PAULO_FALLBACK_OFFSET_MS);
    return fallback.toISOString().slice(0, 10);
  }
  try {
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: SAO_PAULO_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date);
    const pick = (type) => parts.find((part) => part.type === type)?.value ?? "";
    const year = pick("year");
    const month = pick("month");
    const day = pick("day");
    if (year && month && day) return `${year}-${month}-${day}`;
  } catch {
    // Sem dados de fuso no ambiente: cai no deslocamento fixo abaixo.
  }
  const shifted = new Date(date.getTime() - SAO_PAULO_FALLBACK_OFFSET_MS);
  return shifted.toISOString().slice(0, 10);
}

/**
 * Nome de arquivo ASCII e sem PII (`copia-integral-prontuario-AAAA-MM-DD.html`).
 * @param {unknown} generatedAt
 * @returns {string}
 */
export function buildRecordExportFilename(generatedAt) {
  return `copia-integral-prontuario-${dateKeyInSaoPaulo(generatedAt)}.html`;
}

/**
 * @param {unknown} iso
 * @returns {string}
 */
export function formatRecordExportDateTimeSp(iso) {
  const date = toValidDate(iso);
  if (!date) return "data indisponível";
  try {
    const formatted = new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: SAO_PAULO_TIMEZONE,
    }).format(date);
    return `${formatted} (horário de Brasília)`;
  } catch {
    const shifted = new Date(date.getTime() - SAO_PAULO_FALLBACK_OFFSET_MS);
    return `${shifted.toISOString().slice(0, 16).replace("T", " ")} (horário de Brasília)`;
  }
}

/**
 * @param {unknown} bytes
 * @returns {string}
 */
export function formatRecordExportBytes(bytes) {
  const value = typeof bytes === "number" && Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  if (value < 1024) return `${Math.round(value)} bytes`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  return `${(value / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

const EXPORT_STYLES = `
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 32px 20px 48px;
      font-family: "DM Sans", "Segoe UI", system-ui, -apple-system, sans-serif;
      font-size: 15px;
      line-height: 1.55;
      color: #10202b;
      background: #f2f2f2;
    }
    main, header, footer { max-width: 880px; margin: 0 auto; }
    header { background: #ffffff; border: 1px solid #d7e2ea; border-top: 6px solid #023859; border-radius: 12px; padding: 24px; margin-bottom: 24px; }
    .eyebrow { margin: 0 0 4px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: #0367a6; font-weight: 700; }
    h1 { margin: 0 0 12px; font-size: 24px; line-height: 1.25; color: #023859; }
    h2 { margin: 0 0 12px; font-size: 19px; color: #023859; }
    h3 { margin: 0 0 4px; font-size: 15px; color: #023859; }
    h4 { margin: 18px 0 6px; font-size: 14px; color: #023859; }
    .meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 8px 20px; margin: 0 0 16px; }
    .meta div { min-width: 0; }
    .meta dt { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #4a5b68; }
    .meta dd { margin: 2px 0 0; font-weight: 600; overflow-wrap: anywhere; }
    .notice { margin: 0; padding: 12px 14px; border-radius: 8px; background: #eaf2f8; border: 1px solid #c7dbe9; font-size: 13px; color: #023859; }
    section { background: #ffffff; border: 1px solid #d7e2ea; border-radius: 12px; padding: 24px; margin-bottom: 20px; }
    .section-hint { margin: 0 0 16px; font-size: 13px; color: #4a5b68; }
    .block { border-left: 3px solid #049dbf; padding: 4px 0 4px 14px; margin: 14px 0; }
    .prose { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
    .empty { margin: 0; font-size: 14px; color: #4a5b68; font-style: italic; }
    .encounter { border: 1px solid #d7e2ea; border-radius: 10px; padding: 18px; margin: 16px 0; background: #fbfdfe; }
    .encounter-head { display: flex; flex-wrap: wrap; gap: 8px 16px; align-items: baseline; margin-bottom: 6px; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 12px; font-weight: 700; border: 1px solid transparent; }
    .badge-finalized { background: #e7f4ec; color: #14532d; border-color: #b7dfc6; }
    .badge-draft { background: #eaf2f8; color: #023859; border-color: #c7dbe9; }
    .encounter-meta { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 6px 18px; margin: 8px 0 4px; font-size: 13px; color: #33475a; }
    .encounter-meta span { overflow-wrap: anywhere; }
    .hash { display: block; margin-top: 4px; font-family: ui-monospace, "SFMono-Regular", Menlo, monospace; font-size: 11px; color: #4a5b68; overflow-wrap: anywhere; }
    .addendums { margin: 14px 0 0; padding: 0; list-style: none; }
    .addendums li { border: 1px dashed #c7dbe9; border-radius: 8px; padding: 10px 12px; margin-top: 8px; background: #ffffff; }
    .addendum-date { display: block; font-size: 12px; letter-spacing: .04em; color: #0367a6; font-weight: 700; margin-bottom: 4px; }
    .contacts { margin: 0; padding-left: 1.2rem; }
    .contacts li { margin-top: 4px; overflow-wrap: anywhere; }
    .attachments { margin: 16px 0 0; display: flex; flex-direction: column; gap: 14px; }
    .attachment { margin: 0; border: 1px solid #d7e2ea; border-radius: 10px; padding: 14px; background: #fbfdfe; }
    .attachment figcaption { font-size: 13px; color: #33475a; margin-bottom: 8px; font-weight: 600; overflow-wrap: anywhere; }
    .attachment-image { display: block; max-width: 100%; height: auto; border: 1px solid #d7e2ea; border-radius: 8px; background: #ffffff; }
    .attachment-link { display: inline-block; padding: 10px 14px; border-radius: 8px; background: #023859; color: #ffffff; font-weight: 600; font-size: 14px; text-decoration: none; }
    table { width: 100%; border-collapse: collapse; font-size: 14px; }
    caption { text-align: left; font-size: 13px; color: #4a5b68; margin-bottom: 8px; }
    th, td { text-align: left; padding: 8px 10px; border-bottom: 1px solid #e3ecf3; vertical-align: top; }
    th { font-size: 12px; text-transform: uppercase; letter-spacing: .06em; color: #023859; }
    footer { font-size: 12px; color: #4a5b68; text-align: center; }
    @media print {
      body { background: #ffffff; padding: 0; }
      header, section { border: 1px solid #b9c9d6; }
    }
`;

function renderClinicalBlock(label, text) {
  const clean = typeof text === "string" ? text.trim() : "";
  if (clean.length === 0) return "";
  return `      <div class="block">
        <h3>${escapeHtml(label)}</h3>
        <p class="prose">${escapeHtml(clean)}</p>
      </div>`;
}

function renderSummarySection(summary) {
  const content =
    summary && typeof summary === "object" && summary.content && typeof summary.content === "object"
      ? summary.content
      : null;

  const blocks = [];
  for (const [key, label] of Object.entries(RECORD_EXPORT_SUMMARY_FIELD_LABELS)) {
    const rendered = renderClinicalBlock(label, content ? content[key] : "");
    if (rendered) blocks.push(rendered);
  }

  const details = [];
  if (summary && typeof summary === "object") {
    if (typeof summary.version === "number" && summary.version > 0) {
      details.push(`Versão ${escapeHtml(summary.version)}`);
    }
    if (typeof summary.updatedAt === "string" && summary.updatedAt.length > 0) {
      details.push(`Atualizado em ${escapeHtml(formatRecordExportDateTimeSp(summary.updatedAt))}`);
    }
  }

  return `  <section id="resumo-clinico" aria-labelledby="titulo-resumo-clinico">
    <h2 id="titulo-resumo-clinico">Resumo clínico longitudinal</h2>
    ${details.length > 0 ? `<p class="section-hint">${details.join(" · ")}</p>` : ""}
    ${
      blocks.length > 0
        ? blocks.join("\n")
        : `    <p class="empty">Nenhum resumo clínico registrado para este paciente.</p>`
    }
  </section>`;
}

function renderSupportContactsSection(contacts) {
  const rows = (Array.isArray(contacts) ? contacts : [])
    .map((contact) => (contact && typeof contact === "object" ? contact : {}))
    .map((row) => {
      const name = typeof row.name === "string" ? row.name.trim() : "";
      const phone = typeof row.phone === "string" ? row.phone.trim() : "";
      if (name.length === 0 || phone.length === 0) return "";
      const relationship = typeof row.relationship === "string" ? row.relationship.trim() : "";
      return `      <li><strong>${escapeHtml(name)}</strong>${
        relationship.length > 0 ? ` — ${escapeHtml(relationship)}` : ""
      } · ${escapeHtml(phone)}</li>`;
    })
    .filter((item) => item.length > 0);

  const content =
    rows.length > 0
      ? `    <ul class="contacts">\n${rows.join("\n")}\n    </ul>`
      : `    <p class="empty">Nenhum contato de apoio ativo informado pelo paciente.</p>`;

  return `  <section id="contatos-apoio" aria-labelledby="titulo-contatos-apoio">
    <h2 id="titulo-contatos-apoio">Contatos de apoio autorizados pelo paciente</h2>
    <p class="section-hint">Informados pelo próprio paciente no portal, com consentimento registrado e revogável. Contatos com consentimento revogado não constam desta cópia.</p>
${content}
  </section>`;
}

function sortByTimestampThenId(rows) {
  return [...rows].sort((a, b) => {
    const aKey = typeof a?.createdAt === "string" ? a.createdAt : "";
    const bKey = typeof b?.createdAt === "string" ? b.createdAt : "";
    if (aKey !== bKey) return aKey < bKey ? -1 : 1;
    const aId = typeof a?.id === "string" ? a.id : "";
    const bId = typeof b?.id === "string" ? b.id : "";
    return aId < bId ? -1 : aId > bId ? 1 : 0;
  });
}

function renderEncounter(encounter) {
  const row = encounter && typeof encounter === "object" ? encounter : {};
  const isFinalized = row.status === "FINALIZED";
  const statusLabel = isFinalized
    ? RECORD_EXPORT_STATUS_LABELS.FINALIZED
    : RECORD_EXPORT_STATUS_LABELS.IN_PROGRESS;

  const meta = [];
  if (typeof row.version === "number" && row.version > 0) {
    meta.push(`Versão ${escapeHtml(row.version)}`);
  }
  if (typeof row.createdAt === "string" && row.createdAt.length > 0) {
    meta.push(`Criado em ${escapeHtml(formatRecordExportDateTimeSp(row.createdAt))}`);
  }
  if (typeof row.finalizedAt === "string" && row.finalizedAt.length > 0) {
    meta.push(`Finalizado em ${escapeHtml(formatRecordExportDateTimeSp(row.finalizedAt))}`);
  }
  if (typeof row.appointmentStartsAt === "string" && row.appointmentStartsAt.length > 0) {
    meta.push(
      `Consulta vinculada em ${escapeHtml(formatRecordExportDateTimeSp(row.appointmentStartsAt))}`
    );
  }

  const content = row.content && typeof row.content === "object" ? row.content : null;
  const blocks = [];
  for (const [key, label] of Object.entries(RECORD_EXPORT_ENCOUNTER_FIELD_LABELS)) {
    const rendered = renderClinicalBlock(label, content ? content[key] : "");
    if (rendered) blocks.push(rendered);
  }

  const addendums = Array.isArray(row.addendums) ? row.addendums : [];
  const addendumItems = sortByTimestampThenId(addendums)
    .map((addendum) => {
      const text = typeof addendum?.text === "string" ? addendum.text.trim() : "";
      if (text.length === 0) return "";
      const when = formatRecordExportDateTimeSp(addendum?.createdAt);
      return `        <li>
          <span class="addendum-date">Adendo registrado em ${escapeHtml(when)}</span>
          <p class="prose">${escapeHtml(text)}</p>
        </li>`;
    })
    .filter((item) => item.length > 0);

  const hash =
    typeof row.contentSha256 === "string" && row.contentSha256.length > 0
      ? `      <span class="hash">SHA-256 do conteúdo canônico: ${escapeHtml(row.contentSha256)}</span>`
      : "";

  const metaLine =
    meta.length > 0
      ? `      <div class="encounter-meta">${meta.map((item) => `<span>${item}</span>`).join("")}</div>`
      : "";

  const bodyBlocks =
    blocks.length > 0
      ? blocks.join("\n")
      : `      <p class="empty">Sem conteúdo registrado neste prontuário.</p>`;

  const addendumBlock =
    addendumItems.length > 0
      ? `      <h4>Adendos</h4>\n      <ul class="addendums">\n${addendumItems.join("\n")}\n      </ul>`
      : "";

  return `    <article class="encounter">
      <div class="encounter-head">
        <span class="badge ${isFinalized ? "badge-finalized" : "badge-draft"}">${escapeHtml(statusLabel)}</span>
      </div>
${metaLine}
${hash}
${bodyBlocks}
${addendumBlock}
    </article>`;
}

function renderEncountersSection(encounters) {
  const sorted = sortByTimestampThenId(Array.isArray(encounters) ? encounters : []);
  const content =
    sorted.length > 0
      ? sorted.map((encounter) => renderEncounter(encounter)).join("\n")
      : `    <p class="empty">Nenhum prontuário registrado para este paciente.</p>`;

  return `  <section id="prontuarios" aria-labelledby="titulo-prontuarios">
    <h2 id="titulo-prontuarios">Prontuários</h2>
    <p class="section-hint">Registros em ordem cronológica de criação. Prontuário finalizado é imutável; retificações aparecem como adendos.</p>
${content}
  </section>`;
}

/**
 * Base64 estrito: só o alfabeto padrão, com preenchimento correto. Nada além disso
 * entra em atributo `src`/`href` — evita injeção e conteúdo degenerado.
 * @param {unknown} value
 * @returns {boolean}
 */
function isSafeBase64(value) {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length % 4 === 0 &&
    /^[A-Za-z0-9+/]+={0,2}$/.test(value)
  );
}

function documentSequenceLabel(index) {
  return String(index + 1).padStart(2, "0");
}

function resolveDocumentEmbed(row) {
  const embed = row.embed && typeof row.embed === "object" ? row.embed : null;
  if (!embed) return null;
  const mimeType = typeof embed.mimeType === "string" ? embed.mimeType : "";
  if (!RECORD_EXPORT_EMBEDDABLE_MIME_TYPES.includes(mimeType)) return null;
  if (!isSafeBase64(embed.base64)) return null;
  return { mimeType, base64: embed.base64 };
}

function resolveEmbedStatusLabel(row, embed) {
  if (embed) return RECORD_EXPORT_EMBED_STATUS_LABELS.EMBEDDED;
  const reason = typeof row.embedSkippedReason === "string" ? row.embedSkippedReason : "";
  const skipLabel = RECORD_EXPORT_EMBED_SKIP_LABELS[reason];
  if (typeof skipLabel === "string") return skipLabel;
  return RECORD_EXPORT_EMBED_STATUS_LABELS.METADATA_ONLY;
}

function mimeLabelFor(mimeType) {
  if (typeof RECORD_EXPORT_MIME_LABELS[mimeType] === "string") return RECORD_EXPORT_MIME_LABELS[mimeType];
  return typeof mimeType === "string" && mimeType.length > 0 ? mimeType : "Formato não informado";
}

/**
 * Embute o conteúdo de um documento como `data:` URI. Imagens entram em `<img>`
 * (imprimíveis); PDFs entram em link de download offline, sem recurso externo.
 * O nome do anexo é sequencial (`documento-01.pdf`) — sem nome original, UUID ou chave.
 */
function renderEmbeddedDocument(row, index) {
  const embed = resolveDocumentEmbed(row);
  if (!embed) return "";

  const sequence = documentSequenceLabel(index);
  const mimeLabel = mimeLabelFor(embed.mimeType);
  const when = formatRecordExportDateTimeSp(row.createdAt);
  const caption = `Documento ${sequence} — ${mimeLabel} (${when})`;

  if (embed.mimeType === "application/pdf") {
    return `        <figure class="attachment">
          <figcaption>${escapeHtml(caption)}</figcaption>
          <a class="attachment-link" href="data:application/pdf;base64,${embed.base64}" download="documento-${sequence}.pdf">Baixar documento ${escapeHtml(sequence)} (PDF)</a>
        </figure>`;
  }

  return `        <figure class="attachment">
          <figcaption>${escapeHtml(caption)}</figcaption>
          <img class="attachment-image" src="data:${embed.mimeType};base64,${embed.base64}" alt="${escapeHtml(`Documento ${sequence} — imagem ${mimeLabel} registrada em ${when}`)}" />
        </figure>`;
}

function renderDocumentsSection(documents) {
  const sorted = sortByTimestampThenId(Array.isArray(documents) ? documents : []);
  const normalized = sorted.map((document) =>
    document && typeof document === "object" ? document : {}
  );

  const rows = normalized
    .map((row) => {
      const kindLabel = RECORD_EXPORT_DOCUMENT_KIND_LABELS[row.kind] ?? "Documento do paciente";
      const embed = resolveDocumentEmbed(row);
      const statusLabel = resolveEmbedStatusLabel(row, embed);
      return `        <tr>
          <td>${escapeHtml(kindLabel)}</td>
          <td>${escapeHtml(mimeLabelFor(row.mimeType))}</td>
          <td>${escapeHtml(formatRecordExportBytes(row.sizeBytes))}</td>
          <td>${escapeHtml(formatRecordExportDateTimeSp(row.createdAt))}</td>
          <td>${escapeHtml(statusLabel)}</td>
        </tr>`;
    })
    .join("\n");

  const attachments = normalized
    .map((row, index) => renderEmbeddedDocument(row, index))
    .filter((item) => item.length > 0);

  const content =
    rows.length > 0
      ? `    <table>
      <caption>Documentos privados registrados no cofre do paciente</caption>
      <thead>
        <tr>
          <th scope="col">Origem</th>
          <th scope="col">Formato</th>
          <th scope="col">Tamanho</th>
          <th scope="col">Data</th>
          <th scope="col">Conteúdo</th>
        </tr>
      </thead>
      <tbody>
${rows}
      </tbody>
    </table>`
      : `    <p class="empty">Nenhum documento privado registrado para este paciente.</p>`;

  const attachmentsBlock =
    attachments.length > 0
      ? `    <h4>Arquivos embutidos nesta cópia</h4>
    <div class="attachments">
${attachments.join("\n")}
    </div>`
      : "";

  return `  <section id="documentos" aria-labelledby="titulo-documentos">
    <h2 id="titulo-documentos">Documentos privados do paciente</h2>
    <p class="section-hint">Os arquivos disponíveis são embutidos nesta cópia até o limite de tamanho e de quantidade; acima do limite, permanecem apenas os metadados.</p>
${content}
${attachmentsBlock}
  </section>`;
}

/**
 * Compõe a cópia integral do prontuário em HTML autocontido e imprimível.
 *
 * @param {{
 *   patientName?: string,
 *   generatedAt?: string,
 *   doctorName?: string,
 *   summary?: { version?: number, updatedAt?: string | null, content?: Record<string, string> | null } | null,
 *   supportContacts?: Array<{ name?: string, relationship?: string, phone?: string }>,
 *   encounters?: Array<{
 *     id?: string,
 *     status?: string,
 *     version?: number,
 *     createdAt?: string,
 *     finalizedAt?: string | null,
 *     appointmentStartsAt?: string | null,
 *     contentSha256?: string | null,
 *     content?: Record<string, string> | null,
 *     addendums?: Array<{ id?: string, createdAt?: string, text?: string }>
 *   }>,
 *   documents?: Array<{
 *     kind?: string,
 *     mimeType?: string,
 *     sizeBytes?: number,
 *     createdAt?: string,
 *     embed?: { base64?: string, mimeType?: string } | null,
 *     embedSkippedReason?: "SIZE_LIMIT" | "DOCUMENT_LIMIT" | "STORAGE_UNAVAILABLE" | null
 *   }>
 * }} data
 * @returns {string}
 */
export function buildPatientRecordExportHtml(data) {
  const input = data && typeof data === "object" ? data : {};

  const patientName =
    typeof input.patientName === "string" && input.patientName.trim().length > 0
      ? input.patientName.trim()
      : "Paciente sem nome registrado";
  const doctorName =
    typeof input.doctorName === "string" && input.doctorName.trim().length > 0
      ? input.doctorName.trim()
      : "Médico responsável";
  const generatedAt =
    typeof input.generatedAt === "string" && input.generatedAt.length > 0
      ? input.generatedAt
      : new Date().toISOString();

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <meta name="robots" content="noindex, nofollow" />
  <title>Cópia integral do prontuário — ${escapeHtml(patientName)}</title>
  <style>${EXPORT_STYLES}  </style>
</head>
<body>
  <header>
    <p class="eyebrow">Cópia integral do prontuário</p>
    <h1>Prontuário eletrônico de ${escapeHtml(patientName)}</h1>
    <dl class="meta">
      <div>
        <dt>Paciente</dt>
        <dd>${escapeHtml(patientName)}</dd>
      </div>
      <div>
        <dt>Gerado em</dt>
        <dd>${escapeHtml(formatRecordExportDateTimeSp(generatedAt))}</dd>
      </div>
      <div>
        <dt>Emitido por</dt>
        <dd>${escapeHtml(doctorName)} — médico responsável</dd>
      </div>
    </dl>
    <p class="notice">Documento com dados clínicos sensíveis. A entrega ao titular ocorre exclusivamente por meio autenticado, nunca por link público. O prontuário é mantido por, no mínimo, 20 anos a partir do último registro.</p>
  </header>
  <main>
${renderSummarySection(input.summary)}
${renderSupportContactsSection(input.supportContacts)}
${renderEncountersSection(input.encounters)}
${renderDocumentsSection(input.documents)}
  </main>
  <footer>
    <p>Cópia gerada pelo sistema do consultório a partir do registro eletrônico criptografado. Correções de conteúdo clínico não alteram o registro original: são acrescidas por adendo.</p>
  </footer>
</body>
</html>
`;
}
