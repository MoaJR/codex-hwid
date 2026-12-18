export const RECORD_EXPORT_ENCOUNTER_FIELD_LABELS: Readonly<{
  anamnese: string;
  exameEstadoMental: string;
  hipotesesDiagnosticas: string;
  conduta: string;
}>;

export const RECORD_EXPORT_SUMMARY_FIELD_LABELS: Readonly<{
  alergias: string;
  comorbidades: string;
  medicacoesContinuas: string;
  alertasClinicos: string;
}>;

export const RECORD_EXPORT_DOCUMENT_KIND_LABELS: Readonly<{
  EXAM_UPLOAD: string;
  ISSUED_DOCUMENT: string;
}>;

export const RECORD_EXPORT_MIME_LABELS: Readonly<Record<string, string>>;

export function escapeHtml(value: unknown): string;
export function dateKeyInSaoPaulo(iso: unknown): string;
export function buildRecordExportFilename(generatedAt: unknown): string;
export function formatRecordExportDateTimeSp(iso: unknown): string;
export function formatRecordExportBytes(bytes: unknown): string;

export interface ClinicalRecordExportSummaryInput {
  version?: number;
  updatedAt?: string | null;
  content?: Record<string, string> | null;
}

export interface ClinicalRecordExportAddendumInput {
  id?: string;
  createdAt?: string;
  text?: string;
}

export interface ClinicalRecordExportEncounterInput {
  id?: string;
  status?: string;
  version?: number;
  createdAt?: string;
  finalizedAt?: string | null;
  appointmentStartsAt?: string | null;
  contentSha256?: string | null;
  content?: Record<string, string> | null;
  addendums?: ClinicalRecordExportAddendumInput[];
}

export interface ClinicalRecordExportDocumentInput {
  kind?: string;
  mimeType?: string;
  sizeBytes?: number;
  createdAt?: string;
}

export interface ClinicalRecordExportInput {
  patientName?: string;
  doctorName?: string;
  generatedAt?: string;
  summary?: ClinicalRecordExportSummaryInput | null;
  encounters?: ClinicalRecordExportEncounterInput[];
  documents?: ClinicalRecordExportDocumentInput[];
}

export function buildPatientRecordExportHtml(data: ClinicalRecordExportInput): string;
