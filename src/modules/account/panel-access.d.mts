export type ExperienceKind = "professional" | "patient";
export type PanelIconName =
  | "home"
  | "calendar"
  | "patients"
  | "record"
  | "prescription"
  | "documents"
  | "support"
  | "article"
  | "sliders"
  | "shield";

export interface PanelModuleItem {
  id: string;
  group: string;
  title: string;
  shortTitle: string;
  description: string;
  href: string;
  icon: PanelIconName;
  mobilePriority: number | null;
  implemented: boolean;
}

export interface PanelNavigationGroup {
  label: string;
  items: PanelModuleItem[];
}

export interface PanelProfile {
  experience: ExperienceKind;
  id: "titular" | "admin" | "secretary" | "patient";
  panelTitle: string;
  brandSubtitle: string;
  badgeLabel: string;
}

export interface PanelQueryOptions {
  includeUnimplemented?: boolean;
}

export const PANEL_MODULES: ReadonlyArray<{
  id: string;
  experience: "shared" | ExperienceKind;
  group: string;
  patientGroup?: string;
  title: string;
  patientTitle?: string;
  shortTitle: string;
  description: string;
  patientDescription?: string;
  href: string;
  icon: PanelIconName;
  roles: string[];
  mobilePriority: number | null;
  implemented: boolean;
}>;

export function experienceForRoles(rawRoles: unknown): ExperienceKind | null;
export function profileForRoles(rawRoles: unknown): PanelProfile | null;
export function modulesForRoles(rawRoles: unknown, options?: PanelQueryOptions): PanelModuleItem[];
export function navigationForRoles(
  rawRoles: unknown,
  options?: PanelQueryOptions
): PanelNavigationGroup[];
export function mobileNavigationForRoles(
  rawRoles: unknown,
  options?: PanelQueryOptions
): { items: PanelModuleItem[]; hasMore: boolean };
export function sectionForPath(
  pathname: string,
  rawRoles: unknown,
  options?: PanelQueryOptions
): { activeId: string | null; title: string; shortTitle: string };
