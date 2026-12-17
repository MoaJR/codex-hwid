import "server-only";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";
import {
  getPatientPortalSchedulingView,
  getStaffSchedulingWorkspace,
  type PatientAppointmentDto,
  type PatientRequestDto,
  type StaffAppointmentDto,
  type StaffPendingRequestDto,
} from "@/modules/scheduling/scheduling-store";
import {
  getAdminEditorialSummary,
  type EditorialArticleListItem,
} from "@/modules/content/editorial-store";
import { listSecretaryAccounts } from "@/modules/account/provisioning";
import { getPrisma } from "@/server/db/client";

export interface PanelNavBadges {
  schedule?: number;
  content?: number;
  patient?: number;
}

export interface StaffSchedulingOverview {
  doctorDisplayName: string;
  timezone: string;
  serverNow: string;
  counts: {
    pendingRequests: number;
    todayConfirmed: number;
    upcomingConfirmed: number;
    awaitingOutcome: number;
    totalPatients: number;
    activeRules: number;
  };
  upcomingAppointments: StaffAppointmentDto[];
  pendingRequests: StaffPendingRequestDto[];
}

export interface EditorialOverview {
  counts: {
    total: number;
    draft: number;
    inReview: number;
    published: number;
    archived: number;
  };
  recentArticles: EditorialArticleListItem[];
}

export interface PatientOverview {
  timezone: string;
  nextAppointment: PatientAppointmentDto | null;
  upcomingCount: number;
  activePendingRequest: PatientRequestDto | null;
  recentHistoryCount: number;
  recentHistory: PatientAppointmentDto[];
  availableServicesCount: number;
}

export interface AuthenticatedOverviewData {
  scheduling: StaffSchedulingOverview | null;
  editorial: EditorialOverview | null;
  secretariesCount: number | null;
  patientPortal: PatientOverview | null;
}

function formatSpDateKey(isoOrDate: string | Date, timezone = "America/Sao_Paulo"): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

export async function getNavigationBadges(actor: VerifiedActor): Promise<PanelNavBadges> {
  const badges: PanelNavBadges = {};
  const prisma = getPrisma();

  const canWriteSchedule = actor.roles.includes(ROLES.DOCTOR)
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });
  const canWriteContent = canAccess(actor, PERMISSIONS.CONTENT_WRITE);
  const canReadPatient = canAccess(actor, PERMISSIONS.PATIENT_PORTAL, {
    patientUserId: actor.userId,
  });

  await Promise.all([
    canWriteSchedule
      ? (async () => {
          try {
            const now = new Date();
            const doctor = actor.roles.includes(ROLES.DOCTOR)
              ? await prisma.doctor.findUnique({
                  where: { userId: actor.userId },
                  select: { id: true },
                })
              : await prisma.doctor.findFirst({ select: { id: true } });
            if (!doctor) return;
            const pending = await prisma.appointmentRequest.count({
              where: { doctorId: doctor.id, status: "PENDING", expiresAt: { gt: now } },
            });
            if (pending > 0) badges.schedule = pending;
          } catch {
            // Ignore transient badge error
          }
        })()
      : Promise.resolve(),
    canWriteContent
      ? (async () => {
          try {
            const inReview = await prisma.article.count({ where: { status: "IN_REVIEW" } });
            if (inReview > 0) badges.content = inReview;
          } catch {
            // Ignore transient badge error
          }
        })()
      : Promise.resolve(),
    canReadPatient
      ? (async () => {
          try {
            const now = new Date();
            const patient = await prisma.patient.findUnique({
              where: { userId: actor.userId },
              select: { id: true },
            });
            if (!patient) return;
            const upcoming = await prisma.appointment.count({
              where: { patientId: patient.id, status: "CONFIRMED", endsAt: { gt: now } },
            });
            if (upcoming > 0) badges.patient = upcoming;
          } catch {
            // Ignore transient badge error
          }
        })()
      : Promise.resolve(),
  ]);

  return badges;
}


export async function getAuthenticatedOverviewData(
  actor: VerifiedActor
): Promise<AuthenticatedOverviewData> {
  const canSchedule = actor.roles.includes(ROLES.DOCTOR)
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  const canEditorial = canAccess(actor, PERMISSIONS.CONTENT_WRITE);
  const canSettings = canAccess(actor, PERMISSIONS.SETTINGS_MANAGE);
  const canPatient =
    canAccess(actor, PERMISSIONS.PATIENT_PORTAL, { patientUserId: actor.userId }) &&
    canAccess(actor, PERMISSIONS.APPOINTMENT_READ, { patientUserId: actor.userId });

  const [schedRes, editorialSummary, secretaries, patientRes] = await Promise.all([
    canSchedule ? getStaffSchedulingWorkspace(actor) : Promise.resolve(null),
    canEditorial ? getAdminEditorialSummary() : Promise.resolve(null),
    canSettings ? listSecretaryAccounts() : Promise.resolve(null),
    canPatient ? getPatientPortalSchedulingView(actor) : Promise.resolve(null),
  ]);

  let scheduling: StaffSchedulingOverview | null = null;
  if (schedRes && schedRes.ok) {
    const ws = schedRes.workspace;
    const nowMs = Date.parse(ws.serverNow);
    const todayKey = formatSpDateKey(ws.serverNow, ws.timezone);

    const confirmed = ws.appointments.filter((a) => a.status === "CONFIRMED");
    const todayConfirmed = confirmed.filter(
      (a) => formatSpDateKey(a.startsAt, ws.timezone) === todayKey
    ).length;
    const upcomingConfirmed = confirmed.filter((a) => Date.parse(a.endsAt) >= nowMs);
    const awaitingOutcome = confirmed.filter((a) => Date.parse(a.startsAt) <= nowMs).length;

    scheduling = {
      doctorDisplayName: ws.doctorDisplayName,
      timezone: ws.timezone,
      serverNow: ws.serverNow,
      counts: {
        pendingRequests: ws.pendingRequests.length,
        todayConfirmed,
        upcomingConfirmed: upcomingConfirmed.length,
        awaitingOutcome,
        totalPatients: ws.patients.length,
        activeRules: ws.rules.length,
      },
      upcomingAppointments: upcomingConfirmed.slice(0, 6),
      pendingRequests: ws.pendingRequests.slice(0, 5),
    };
  }

  let patientPortal: PatientOverview | null = null;
  if (patientRes && patientRes.ok) {
    const v = patientRes.view;
    const activePending = v.requests.find((r) => r.status === "PENDING") ?? null;
    patientPortal = {
      timezone: v.timezone,
      nextAppointment: v.upcomingAppointments[0] ?? null,
      upcomingCount: v.upcomingAppointments.length,
      activePendingRequest: activePending,
      recentHistoryCount: v.recentHistory.length,
      recentHistory: v.recentHistory.slice(0, 4),
      availableServicesCount: v.services.length,
    };
  }

  return {
    scheduling,
    editorial: editorialSummary,
    secretariesCount: secretaries ? secretaries.length : null,
    patientPortal,
  };
}
