export const ISSUED_DOCUMENT_PRINT_DISCLAIMER: string;

export function buildIssuedDocumentFilename(issuedAt: unknown): string;

export interface IssuedDocumentProfessionalView {
  displayName?: string;
  titleLabel?: string;
  crm?: string;
  rqe?: string;
  contactPhone?: string;
  contactEmail?: string;
  clinicAddress?: string;
}

export function buildIssuedDocumentHtml(input: {
  type: unknown;
  content: unknown;
  issuedAt: unknown;
  patientName: unknown;
  professional?: IssuedDocumentProfessionalView;
}): string;
