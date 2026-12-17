import "server-only";
import { cache } from "react";
import { DOCTOR_CONFIG } from "@/config/doctor";
import { getPrisma, isDatabaseConfigured } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import {
  buildPublicInstitutionalView,
  normalizeInstitutionalSettingsInput,
  type InstitutionalCompletionSummary,
  type ProfessionalTitleModeValue,
  type PublicInstitutionalView,
} from "@/modules/settings/institutional.mjs";

const SINGLETON_KEY = "default";

const SETTINGS_SELECT = {
  id: true,
  professionalTitleMode: true,
  crm: true,
  rqe: true,
  biography: true,
  contactEmail: true,
  contactPhone: true,
  clinicAddress: true,
  serviceHours: true,
  lgpdContactEmail: true,
  lgpdControllerName: true,
  version: true,
  updatedAt: true,
} as const;

export interface AdminInstitutionalSettingsDto {
  professionalTitleMode: ProfessionalTitleModeValue;
  crm: string;
  rqe: string;
  biography: string;
  contactEmail: string;
  contactPhone: string;
  clinicAddress: string;
  serviceHours: string;
  lgpdContactEmail: string;
  lgpdControllerName: string;
  version: number;
  updatedAt: string | null;
  completion: InstitutionalCompletionSummary;
}

export interface UpdateInstitutionalSettingsInput {
  professionalTitleMode: ProfessionalTitleModeValue;
  crm?: string | null;
  rqe?: string | null;
  biography?: string | null;
  contactEmail?: string | null;
  contactPhone?: string | null;
  clinicAddress?: string | null;
  serviceHours?: string | null;
  lgpdContactEmail?: string | null;
  lgpdControllerName?: string | null;
  version: number;
}

function projectAdminSettingsDto(
  row: {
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
    version: number;
    updatedAt: Date;
  } | null
): AdminInstitutionalSettingsDto {
  const publicView = buildPublicInstitutionalView(row, { name: DOCTOR_CONFIG.name });

  return {
    professionalTitleMode: row?.professionalTitleMode ?? "PSYCHIATRIST",
    crm: row?.crm ?? "",
    rqe: row?.rqe ?? "",
    biography: row?.biography ?? "",
    contactEmail: row?.contactEmail ?? "",
    contactPhone: row?.contactPhone ?? "",
    clinicAddress: row?.clinicAddress ?? "",
    serviceHours: row?.serviceHours ?? "",
    lgpdContactEmail: row?.lgpdContactEmail ?? "",
    lgpdControllerName: row?.lgpdControllerName ?? "",
    version: row?.version ?? 0,
    updatedAt: row?.updatedAt ? row.updatedAt.toISOString() : null,
    completion: publicView.completion,
  };
}

export const getPublicInstitutionalSettings = cache(
  async (): Promise<PublicInstitutionalView> => {
    if (isDatabaseConfigured()) {
      try {
        const prisma = getPrisma();
        const row = await prisma.clinicSettings.findUnique({
          where: { singletonKey: SINGLETON_KEY },
          select: SETTINGS_SELECT,
        });
        return buildPublicInstitutionalView(row, { name: DOCTOR_CONFIG.name });
      } catch {
        // Fallback safely when DB is unavailable during static build checks
      }
    }

    return buildPublicInstitutionalView(null, { name: DOCTOR_CONFIG.name });
  }
);

export async function getAdminInstitutionalSettings(
  actor: VerifiedActor
): Promise<AdminInstitutionalSettingsDto | null> {
  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return null;
  }

  const prisma = getPrisma();
  const row = await prisma.clinicSettings.findUnique({
    where: { singletonKey: SINGLETON_KEY },
    select: SETTINGS_SELECT,
  });

  return projectAdminSettingsDto(row);
}

export async function updateInstitutionalSettings(
  actor: VerifiedActor,
  rawInput: UpdateInstitutionalSettingsInput
): Promise<
  | { ok: true; settings: AdminInstitutionalSettingsDto }
  | { ok: false; code: "FORBIDDEN" | "VERSION_CONFLICT"; currentVersion?: number }
> {
  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const normalized = normalizeInstitutionalSettingsInput(
    rawInput as unknown as Record<string, unknown>
  );
  const prisma = getPrisma();

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('clinic_settings:default'))`;

    const existing = await tx.clinicSettings.findUnique({
      where: { singletonKey: SINGLETON_KEY },
      select: { id: true, version: true },
    });

    const currentVersion = existing?.version ?? 0;
    if (rawInput.version !== currentVersion) {
      return {
        ok: false as const,
        code: "VERSION_CONFLICT" as const,
        currentVersion,
      };
    }

    const saved = existing
      ? await tx.clinicSettings.update({
          where: { id: existing.id },
          data: {
            ...normalized,
            version: existing.version + 1,
            updatedByUserId: actor.userId,
          },
          select: SETTINGS_SELECT,
        })
      : await tx.clinicSettings.create({
          data: {
            singletonKey: SINGLETON_KEY,
            ...normalized,
            version: 1,
            updatedByUserId: actor.userId,
          },
          select: SETTINGS_SELECT,
        });

    await recordAuditEvent(tx, {
      action: "CLINIC_SETTINGS_UPDATED",
      outcome: "ALLOWED",
      source: "ADMIN_SETTINGS",
      actorUserId: actor.userId,
      resourceType: "ClinicSettings",
      resourceId: saved.id,
    });

    return {
      ok: true as const,
      settings: projectAdminSettingsDto(saved),
    };
  });
}
