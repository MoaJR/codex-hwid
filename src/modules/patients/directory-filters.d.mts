export type PatientDirectoryFilter = "all" | "upcoming" | "no-upcoming" | "pending";
export type PatientDirectorySort = "name" | "next" | "created";

export interface PatientDirectoryFilterable {
  name: string;
  email: string;
  createdAt: string;
  nextAppointment: { startsAt: string } | null;
  pendingRequestCount: number;
}

export interface PatientDirectorySummary {
  total: number;
  withUpcoming: number;
  withoutUpcoming: number;
  withPendingRequest: number;
  newLast30Days: number;
}

export const PATIENT_DIRECTORY_FILTERS: ReadonlyArray<PatientDirectoryFilter>;
export const PATIENT_DIRECTORY_SORTS: ReadonlyArray<PatientDirectorySort>;

export function normalizeDirectoryFilter(value: unknown): PatientDirectoryFilter;
export function normalizeDirectorySort(value: unknown): PatientDirectorySort;
export function normalizePatientQuery(value: unknown): string;
export function foldText(value: unknown): string;
export function matchesPatientDirectoryFilter(
  patient: PatientDirectoryFilterable,
  filter: unknown
): boolean;
export function matchesPatientQuery(patient: PatientDirectoryFilterable, rawQuery: unknown): boolean;
export function sortPatientDirectory<T extends PatientDirectoryFilterable>(
  patients: T[],
  rawSort: unknown
): T[];
export function summarizePatientDirectory(
  patients: PatientDirectoryFilterable[],
  nowMs?: number
): PatientDirectorySummary;
export function applyPatientDirectoryQuery<T extends PatientDirectoryFilterable>(
  patients: T[],
  input?: { query?: unknown; filter?: unknown; sort?: unknown }
): T[];
