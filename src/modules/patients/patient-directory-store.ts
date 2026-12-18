import "server-only";
import { getPrisma } from "@/server/db/client";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";
import {
  applyPatientDirectoryQuery,
  normalizePatientQuery,
  summarizePatientDirectory,
  type PatientDirectorySummary,
} from "./directory-filters.mjs";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PATIENT_LIMIT = 300;
const APPOINTMENT_LIMIT = 1500;

export type AppointmentModalityValue = "IN_PERSON" | "ONLINE";
export type AppointmentStatusValue = "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";

export interface PatientDirectoryAppointmentDto {
  id: string;
  startsAt: string;
  endsAt: string;
  serviceLabel: string;
  modality: AppointmentModalityValue;
  status: AppointmentStatusValue;
}

export interface PatientDirectoryItemDto {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  nextAppointment: PatientDirectoryAppointmentDto | null;
  lastAppointment: PatientDirectoryAppointmentDto | null;
  counts: {
    confirmedUpcoming: number;
    completed: number;
    cancelled: number;
    noShow: number;
  };
  pendingRequestCount: number;
}

export interface PatientDetailDto {
  patient: { id: string; name: string; email: string; createdAt: string };
  timezone: string;
  upcoming: PatientDirectoryAppointmentDto[];
  history: PatientDirectoryAppointmentDto[];
  pendingRequests: Array<{
    id: string;
    startsAt: string;
    serviceLabel: string;
    modality: AppointmentModalityValue;
    expiresAt: string;
  }>;
  counts: { confirmed: number; completed: number; cancelled: number; noShow: number };
}

export interface PatientPaletteItemDto {
  id: string;
  name: string;
  email: string;
}

const APPOINTMENT_SELECT = {
  id: true,
  startsAt: true,
  endsAt: true,
  serviceLabel: true,
  modality: true,
  status: true,
} as const;

type AppointmentRow = {
  id: string;
  startsAt: Date;
  endsAt: Date;
  serviceLabel: string;
  modality: AppointmentModalityValue;
  status: AppointmentStatusValue;
};

function toAppointmentDto(row: AppointmentRow): PatientDirectoryAppointmentDto {
  return {
    id: row.id,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    serviceLabel: row.serviceLabel,
    modality: row.modality,
    status: row.status,
  };
}

/**
 * Regra operacional idêntica à da agenda: DOCTOR no próprio perfil ou SECRETARY na clínica única.
 * ADMIN isolado e PATIENT nunca operam o diretório. Nenhum `doctorId`/`patientId` é autoridade.
 */
function canOperateDirectory(actor: VerifiedActor): boolean {
  return actor.roles.includes(ROLES.DOCTOR)
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });
}

async function resolveDoctorForDirectory(
  prisma: ReturnType<typeof getPrisma>,
  actor: VerifiedActor
): Promise<
  | { ok: true; doctor: { id: string; timezone: string } }
  | { ok: false; code: "FORBIDDEN" | "UNAVAILABLE" }
> {
  if (actor.roles.includes(ROLES.DOCTOR)) {
    const own = await prisma.doctor.findUnique({
      where: { userId: actor.userId },
      select: { id: true, timezone: true },
    });
    if (!own) return { ok: false, code: "FORBIDDEN" };
    return { ok: true, doctor: own };
  }

  const doctors = await prisma.doctor.findMany({
    select: { id: true, timezone: true },
    take: 2,
  });
  if (doctors.length !== 1 || !doctors[0]) {
    return { ok: false, code: "UNAVAILABLE" };
  }
  return { ok: true, doctor: doctors[0] };
}

export async function listPatientDirectory(
  actor: VerifiedActor,
  input: { query?: string; filter?: string; sort?: string } = {}
): Promise<
  | {
      ok: true;
      items: PatientDirectoryItemDto[];
      summary: PatientDirectorySummary;
      timezone: string;
      query: string;
    }
  | { ok: false; code: "FORBIDDEN" | "UNAVAILABLE" }
> {
  if (!canOperateDirectory(actor)) return { ok: false, code: "FORBIDDEN" };

  try {
    const prisma = getPrisma();
    const docRes = await resolveDoctorForDirectory(prisma, actor);
    if (!docRes.ok) return docRes;

    const now = new Date();
    const historyFrom = new Date(now.getTime() - 365 * 24 * 60 * 60_000);

    const [patients, appointments, pendingRequests] = await Promise.all([
      prisma.patient.findMany({
        select: {
          id: true,
          createdAt: true,
          user: { select: { name: true, email: true } },
        },
        orderBy: { user: { name: "asc" } },
        take: PATIENT_LIMIT,
      }),
      prisma.appointment.findMany({
        where: {
          doctorId: docRes.doctor.id,
          OR: [
            { startsAt: { gte: historyFrom } },
            { status: "CONFIRMED", endsAt: { gte: now } },
          ],
        },
        select: { patientId: true, ...APPOINTMENT_SELECT },
        orderBy: { startsAt: "asc" },
        take: APPOINTMENT_LIMIT,
      }),
      prisma.appointmentRequest.findMany({
        where: { doctorId: docRes.doctor.id, status: "PENDING", expiresAt: { gt: now } },
        select: { patientId: true },
        take: 300,
      }),
    ]);

    const pendingByPatient = new Map<string, number>();
    for (const request of pendingRequests) {
      pendingByPatient.set(request.patientId, (pendingByPatient.get(request.patientId) ?? 0) + 1);
    }

    type Entry = {
      next: PatientDirectoryAppointmentDto | null;
      last: PatientDirectoryAppointmentDto | null;
      counts: {
        confirmedUpcoming: number;
        completed: number;
        cancelled: number;
        noShow: number;
      };
    };
    const nowMs = now.getTime();
    const entries = new Map<string, Entry>();

    for (const row of appointments) {
      const dto = toAppointmentDto(row);
      let entry = entries.get(row.patientId);
      if (!entry) {
        entry = {
          next: null,
          last: null,
          counts: { confirmedUpcoming: 0, completed: 0, cancelled: 0, noShow: 0 },
        };
        entries.set(row.patientId, entry);
      }
      const startsMs = row.startsAt.getTime();
      const endsMs = row.endsAt.getTime();

      if (row.status === "CONFIRMED" && endsMs >= nowMs) {
        entry.counts.confirmedUpcoming += 1;
        if (!entry.next || startsMs < Date.parse(entry.next.startsAt)) {
          entry.next = dto;
        }
      }
      if (row.status === "COMPLETED") entry.counts.completed += 1;
      if (row.status === "CANCELLED") entry.counts.cancelled += 1;
      if (row.status === "NO_SHOW") entry.counts.noShow += 1;
      if (startsMs <= nowMs && (!entry.last || startsMs > Date.parse(entry.last.startsAt))) {
        entry.last = dto;
      }
    }

    const items: PatientDirectoryItemDto[] = patients.map((patient) => {
      const entry = entries.get(patient.id);
      return {
        id: patient.id,
        name: patient.user.name,
        email: patient.user.email,
        createdAt: patient.createdAt.toISOString(),
        nextAppointment: entry?.next ?? null,
        lastAppointment: entry?.last ?? null,
        counts: entry?.counts ?? { confirmedUpcoming: 0, completed: 0, cancelled: 0, noShow: 0 },
        pendingRequestCount: pendingByPatient.get(patient.id) ?? 0,
      };
    });

    const summary = summarizePatientDirectory(items, nowMs);
    const query = normalizePatientQuery(input.query);
    const filtered = applyPatientDirectoryQuery(items, {
      query,
      filter: input.filter,
      sort: input.sort,
    });

    return { ok: true, items: filtered, summary, timezone: docRes.doctor.timezone, query };
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }
}

export async function getPatientDetail(
  actor: VerifiedActor,
  patientId: string
): Promise<
  | { ok: true; detail: PatientDetailDto }
  | { ok: false; code: "FORBIDDEN" | "NOT_FOUND" | "UNAVAILABLE" }
> {
  if (!canOperateDirectory(actor)) return { ok: false, code: "FORBIDDEN" };
  const cleanId = typeof patientId === "string" ? patientId.trim() : "";
  if (!UUID_PATTERN.test(cleanId)) return { ok: false, code: "NOT_FOUND" };

  try {
    const prisma = getPrisma();
    const docRes = await resolveDoctorForDirectory(prisma, actor);
    if (!docRes.ok) return docRes;

    const patient = await prisma.patient.findUnique({
      where: { id: cleanId },
      select: {
        id: true,
        createdAt: true,
        user: { select: { name: true, email: true } },
      },
    });
    if (!patient) return { ok: false, code: "NOT_FOUND" };

    const now = new Date();
    const [upcomingRows, historyRows, pendingRows, grouped] = await Promise.all([
      prisma.appointment.findMany({
        where: {
          doctorId: docRes.doctor.id,
          patientId: cleanId,
          status: "CONFIRMED",
          endsAt: { gte: now },
        },
        select: APPOINTMENT_SELECT,
        orderBy: { startsAt: "asc" },
        take: 5,
      }),
      prisma.appointment.findMany({
        where: { doctorId: docRes.doctor.id, patientId: cleanId },
        select: APPOINTMENT_SELECT,
        orderBy: { startsAt: "desc" },
        take: 10,
      }),
      prisma.appointmentRequest.findMany({
        where: {
          doctorId: docRes.doctor.id,
          patientId: cleanId,
          status: "PENDING",
          expiresAt: { gt: now },
        },
        select: {
          id: true,
          startsAt: true,
          serviceLabel: true,
          modality: true,
          expiresAt: true,
        },
        orderBy: { startsAt: "asc" },
        take: 10,
      }),
      prisma.appointment.groupBy({
        by: ["status"],
        where: { doctorId: docRes.doctor.id, patientId: cleanId },
        _count: { _all: true },
      }),
    ]);

    const counts = { confirmed: 0, completed: 0, cancelled: 0, noShow: 0 };
    for (const entry of grouped) {
      const total = entry._count?._all ?? 0;
      if (entry.status === "CONFIRMED") counts.confirmed = total;
      if (entry.status === "COMPLETED") counts.completed = total;
      if (entry.status === "CANCELLED") counts.cancelled = total;
      if (entry.status === "NO_SHOW") counts.noShow = total;
    }

    return {
      ok: true,
      detail: {
        patient: {
          id: patient.id,
          name: patient.user.name,
          email: patient.user.email,
          createdAt: patient.createdAt.toISOString(),
        },
        timezone: docRes.doctor.timezone,
        upcoming: upcomingRows.map(toAppointmentDto),
        history: historyRows.map(toAppointmentDto),
        pendingRequests: pendingRows.map((row) => ({
          id: row.id,
          startsAt: row.startsAt.toISOString(),
          serviceLabel: row.serviceLabel,
          modality: row.modality,
          expiresAt: row.expiresAt.toISOString(),
        })),
        counts,
      },
    };
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }
}

export async function searchPatientsForPalette(
  actor: VerifiedActor,
  rawQuery: string
): Promise<
  | { ok: true; items: PatientPaletteItemDto[] }
  | { ok: false; code: "FORBIDDEN" | "UNAVAILABLE" }
> {
  if (!canOperateDirectory(actor)) return { ok: false, code: "FORBIDDEN" };
  const query = normalizePatientQuery(rawQuery);
  if (query.length < 2) return { ok: true, items: [] };

  try {
    const prisma = getPrisma();
    const docRes = await resolveDoctorForDirectory(prisma, actor);
    if (!docRes.ok) return docRes;

    const rows = await prisma.patient.findMany({
      where: {
        user: {
          OR: [
            { name: { contains: query, mode: "insensitive" } },
            { email: { contains: query, mode: "insensitive" } },
          ],
        },
      },
      select: { id: true, user: { select: { name: true, email: true } } },
      orderBy: { user: { name: "asc" } },
      take: 8,
    });

    return {
      ok: true,
      items: rows.map((row) => ({
        id: row.id,
        name: row.user.name,
        email: row.user.email,
      })),
    };
  } catch {
    return { ok: false, code: "UNAVAILABLE" };
  }
}

