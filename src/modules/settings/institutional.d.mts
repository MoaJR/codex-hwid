export type ProfessionalTitleModeValue = "PSYCHIATRIST" | "POSTGRAD_PSYCHIATRY";

export const PROFESSIONAL_TITLE_MODES: Readonly<{
  PSYCHIATRIST: "PSYCHIATRIST";
  POSTGRAD_PSYCHIATRY: "POSTGRAD_PSYCHIATRY";
}>;

export interface ProfessionalPresentation {
  mode: ProfessionalTitleModeValue;
  titleLabel: string;
  portraitSubtitle: string;
  heroEyebrow: string;
  heroHeading: string;
  portraitBadge: string;
  footerBio: string;
  showsRqePublicly: boolean;
}

export interface NormalizedInstitutionalInput {
  professionalTitleMode: ProfessionalTitleModeValue;
  crm: string | null;
  rqe: string | null;
  biography: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  clinicAddress: string | null;
  serviceHours: string | null;
  lgpdContactEmail: string | null;
  lgpdControllerName: string | null;
}

export interface InstitutionalCompletionSummary {
  credentialsReady: boolean;
  contactReady: boolean;
  lgpdReady: boolean;
  completedCount: number;
  totalCount: number;
}

export interface PublicInstitutionalView {
  professionalTitleMode: ProfessionalTitleModeValue;
  titleLabel: string;
  portraitSubtitle: string;
  heroEyebrow: string;
  heroHeading: string;
  portraitBadge: string;
  footerBio: string;
  showsRqePublicly: boolean;
  crm: string | null;
  publicRqe: string | null;
  credentialsLine: string | null;
  biographyParagraphs: string[];
  hasConfirmedCredentials: boolean;
  contact: {
    email: string | null;
    phone: string | null;
    phoneHref: string | null;
    addressLines: string[];
    hoursLines: string[];
    hasConfirmedContact: boolean;
  };
  lgpd: {
    controllerName: string;
    contactEmail: string | null;
    hasConfirmedChannel: boolean;
  };
  completion: InstitutionalCompletionSummary;
}

export function normalizeOptionalText(raw: unknown, maxLength?: number): string | null;
export function splitSafeParagraphs(raw: unknown): string[];
export function isValidInstitutionalEmail(value: string): boolean;
export function formatPhoneHref(phone: string | null | undefined): string | null;
export function resolveProfessionalPresentation(rawMode: unknown): ProfessionalPresentation;
export function normalizeInstitutionalSettingsInput(
  input: Record<string, unknown>
): NormalizedInstitutionalInput;
export function buildPublicInstitutionalView(
  record?: Record<string, unknown> | null,
  defaults?: { name?: string }
): PublicInstitutionalView;
