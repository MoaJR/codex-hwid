import "server-only";
import crypto from "node:crypto";
import { Prisma, type PrismaClient } from "@prisma/client";
import { getPrisma } from "@/server/db/client";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";
import {
  addCalendarDays,
  computeAvailableSlots,
  intervalsOverlap,
  isSlotAvailableForBooking,
  localDateTimeToUtc,
  type ComputedSlotOption,
} from "@/modules/scheduling/availability.mjs";
import {
  evaluateAppointmentOutcomeTransition,
  evaluateStaffCancelTransition,
} from "@/modules/scheduling/outcomes.mjs";

type DbClient = PrismaClient | Prisma.TransactionClient;

export interface ServiceCatalogDto {
  code: string;
  label: string;
  modality: "IN_PERSON" | "ONLINE";
  durationMinutes: number;
  slotStepMinutes: number;
  bufferBeforeMinutes: number;
  bufferAfterMinutes: number;
}

export interface StaffRuleDto {
  id: string;
  dayOfWeek: number;
  startMinute: number;
  endMinute: number;
  timezone: string;
  active: boolean;
}

export interface StaffExceptionDto {
  id: string;
  kind: "BLOCK" | "EXTRA_OPENING";
  startsAt: string;
  endsAt: string;
}

export interface StaffPatientOptionDto {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  confirmedCount: number;
  completedCount: number;
  noShowCount: number;
  cancelledCount: number;
  totalInWindow: number;
  nextAppointmentAt: string | null;
  nextServiceLabel: string | null;
  hasPendingRequest: boolean;
}

export interface StaffAppointmentDto {
  id: string;
  patientId: string;
  patientName: string;
  serviceCode: string;
  serviceLabel: string;
  modality: "IN_PERSON" | "ONLINE";
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  blockedFrom: string;
  blockedUntil: string;
  timezone: string;
  status: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
  version: number;
}

export interface StaffPendingRequestDto {
  id: string;
  patientId: string;
  patientName: string;
  serviceCode: string;
  serviceLabel: string;
  modality: "IN_PERSON" | "ONLINE";
  durationMinutes: number;
  startsAt: string;
  endsAt: string;
  expiresAt: string;
  timezone: string;
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN" | "EXPIRED";
  version: number;
  createdAt: string;
}

export interface StaffSchedulingWorkspaceDto {
  serverNow: string;
  windowFromIso: string;
  windowUntilIso: string;
  doctorDisplayName: string;
  timezone: string;
  services: ServiceCatalogDto[];
  rules: StaffRuleDto[];
  exceptions: StaffExceptionDto[];
  patients: StaffPatientOptionDto[];
  appointments: StaffAppointmentDto[];
  pendingRequests: StaffPendingRequestDto[];
  slotsByService: Record<string, ComputedSlotOption[]>;
}

export interface PatientAppointmentDto {
  id: string;
  serviceLabel: string;
  modality: "IN_PERSON" | "ONLINE";
  status: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
  startsAt: string;
  endsAt: string;
  timezone: string;
  version: number;
}

export interface PatientRequestDto {
  id: string;
  serviceLabel: string;
  modality: "IN_PERSON" | "ONLINE";
  status: "PENDING" | "APPROVED" | "REJECTED" | "WITHDRAWN" | "EXPIRED";
  startsAt: string;
  endsAt: string;
  timezone: string;
  version: number;
  createdAt: string;
}

export interface PatientSchedulingViewDto {
  timezone: string;
  services: ServiceCatalogDto[];
  slotsByService: Record<string, ComputedSlotOption[]>;
  upcomingAppointments: PatientAppointmentDto[];
  recentHistory: PatientAppointmentDto[];
  requests: PatientRequestDto[];
}

function isPgExclusionOrConflictError(err: unknown): boolean {
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") return true;
    if (err.code === "P2010" || err.code === "P2034") return true;
  }
  const msg = err instanceof Error ? err.message : "";
  return msg.includes("23P01") || msg.includes("Appointment_doctor_no_overlap_excl") || msg.includes("Appointment_patient_no_overlap_excl");
}

/**
 * Resolves the single clinic's Doctor profile for DOCTOR or SECRETARY.
 * Never grants access to isolated ADMIN or PATIENT.
 */
async function resolveDoctorForStaff(
  db: DbClient,
  actor: VerifiedActor
): Promise<
  | { ok: true; doctor: { id: string; userId: string; displayName: string; timezone: string } }
  | { ok: false; code: "FORBIDDEN" | "CLINIC_DOCTOR_UNAVAILABLE" }
> {
  if (actor.roles.includes(ROLES.DOCTOR)) {
    if (!canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })) {
      return { ok: false, code: "FORBIDDEN" };
    }
    const own = await db.doctor.findUnique({
      where: { userId: actor.userId },
      select: { id: true, userId: true, displayName: true, timezone: true },
    });
    if (!own) {
      return { ok: false, code: "CLINIC_DOCTOR_UNAVAILABLE" };
    }
    return { ok: true, doctor: own };
  }

  if (actor.roles.includes(ROLES.SECRETARY)) {
    if (!canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true })) {
      return { ok: false, code: "FORBIDDEN" };
    }
    const doctors = await db.doctor.findMany({
      select: { id: true, userId: true, displayName: true, timezone: true },
      take: 2,
    });
    if (doctors.length !== 1 || !doctors[0]) {
      return { ok: false, code: "CLINIC_DOCTOR_UNAVAILABLE" };
    }
    return { ok: true, doctor: doctors[0] };
  }

  return { ok: false, code: "FORBIDDEN" };
}

/**
 * Resolves the single clinic's Doctor profile for patient slot lookup.
 */
async function resolveSingleClinicDoctor(
  db: DbClient
): Promise<{ id: string; displayName: string; timezone: string } | null> {
  const doctors = await db.doctor.findMany({
    select: { id: true, displayName: true, timezone: true },
    take: 2,
  });
  if (doctors.length !== 1 || !doctors[0]) return null;
  return doctors[0];
}

/**
 * Transitions overdue PENDING requests (`expiresAt <= now`) to EXPIRED inside the active flow.
 */
async function expireOverduePendingRequests(
  db: DbClient,
  doctorId: string,
  now: Date
): Promise<void> {
  const overdue = await db.appointmentRequest.findMany({
    where: {
      doctorId,
      status: "PENDING",
      expiresAt: { lte: now },
    },
    select: { id: true, requestedByUserId: true },
    take: 50,
  });

  for (const req of overdue) {
    const updated = await db.appointmentRequest.updateMany({
      where: { id: req.id, status: "PENDING" },
      data: {
        status: "EXPIRED",
        decidedAt: now,
        version: { increment: 1 },
      },
    });
    if (updated.count === 1) {
      await recordAuditEvent(db, {
        action: "APPOINTMENT_REQUEST_EXPIRED",
        outcome: "ALLOWED",
        source: "SYSTEM_EXPIRY",
        subjectUserId: req.requestedByUserId,
        resourceType: "AppointmentRequest",
        resourceId: req.id,
      });
    }
  }
}

function mapStaffAppointment(row: {
  id: string;
  patientId: string;
  serviceCode: string;
  serviceLabel: string;
  modality: "IN_PERSON" | "ONLINE";
  durationMinutes: number;
  startsAt: Date;
  endsAt: Date;
  blockedFrom: Date;
  blockedUntil: Date;
  timezone: string;
  status: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
  version: number;
  patient: { user: { name: string } };
}): StaffAppointmentDto {
  return {
    id: row.id,
    patientId: row.patientId,
    patientName: row.patient.user.name,
    serviceCode: row.serviceCode,
    serviceLabel: row.serviceLabel,
    modality: row.modality,
    durationMinutes: row.durationMinutes,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    blockedFrom: row.blockedFrom.toISOString(),
    blockedUntil: row.blockedUntil.toISOString(),
    timezone: row.timezone,
    status: row.status,
    version: row.version,
  };
}

export async function getStaffSchedulingWorkspace(
  actor: VerifiedActor,
  windowOpts?: { fromDateKey?: string; toDateKey?: string }
): Promise<
  | { ok: true; workspace: StaffSchedulingWorkspaceDto }
  | { ok: false; code: "FORBIDDEN" | "CLINIC_DOCTOR_UNAVAILABLE" }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;

  const { doctor } = docRes;
  const now = new Date();
  await expireOverduePendingRequests(prisma, doctor.id, now);

  const hasCustomWindow = Boolean(windowOpts?.fromDateKey && windowOpts?.toDateKey);
  const windowFrom =
    hasCustomWindow && windowOpts?.fromDateKey
      ? localDateTimeToUtc(windowOpts.fromDateKey, 0, doctor.timezone)
      : new Date(now.getTime() - 14 * 24 * 60 * 60_000);
  const windowUntil =
    hasCustomWindow && windowOpts?.toDateKey
      ? localDateTimeToUtc(addCalendarDays(windowOpts.toDateKey, 1), 0, doctor.timezone)
      : new Date(now.getTime() + 45 * 24 * 60 * 60_000);

  const slotHorizonUntil = new Date(
    Math.max(windowUntil.getTime(), now.getTime() + 28 * 24 * 60 * 60_000)
  );
  const exceptionHorizonFrom = new Date(Math.min(now.getTime(), windowFrom.getTime()));

  const [services, rules, exceptions, patients, appointments, activeAppointments, pendingReqs] =
    await Promise.all([
      prisma.appointmentService.findMany({
        where: { doctorId: doctor.id, active: true },
        select: {
          code: true,
          label: true,
          modality: true,
          durationMinutes: true,
          slotStepMinutes: true,
          bufferBeforeMinutes: true,
          bufferAfterMinutes: true,
        },
        orderBy: { label: "asc" },
      }),
      prisma.availabilityRule.findMany({
        where: { doctorId: doctor.id, active: true },
        select: {
          id: true,
          dayOfWeek: true,
          startMinute: true,
          endMinute: true,
          timezone: true,
          active: true,
        },
        orderBy: [{ dayOfWeek: "asc" }, { startMinute: "asc" }],
      }),
      prisma.availabilityException.findMany({
        where: {
          doctorId: doctor.id,
          endsAt: { gte: exceptionHorizonFrom },
          startsAt: { lte: slotHorizonUntil },
        },
        select: {
          id: true,
          kind: true,
          startsAt: true,
          endsAt: true,
        },
        orderBy: { startsAt: "asc" },
        take: 150,
      }),
      prisma.patient.findMany({
        select: {
          id: true,
          createdAt: true,
          user: {
            select: {
              name: true,
              email: true,
            },
          },
        },
        orderBy: { user: { name: "asc" } },
        take: 200,
      }),
      prisma.appointment.findMany({
        where: {
          doctorId: doctor.id,
          OR: [
            { startsAt: { gte: windowFrom, lte: windowUntil } },
            { status: "CONFIRMED", startsAt: { lt: windowFrom } },
          ],
        },
        select: {
          id: true,
          patientId: true,
          serviceCode: true,
          serviceLabel: true,
          modality: true,
          durationMinutes: true,
          startsAt: true,
          endsAt: true,
          blockedFrom: true,
          blockedUntil: true,
          timezone: true,
          status: true,
          version: true,
          patient: { select: { user: { select: { name: true } } } },
        },
        orderBy: { startsAt: "asc" },
        take: 300,
      }),
      prisma.appointment.findMany({
        where: {
          doctorId: doctor.id,
          status: { not: "CANCELLED" },
          blockedUntil: { gt: now },
          blockedFrom: { lt: slotHorizonUntil },
        },
        select: {
          id: true,
          status: true,
          blockedFrom: true,
          blockedUntil: true,
        },
      }),
      prisma.appointmentRequest.findMany({
        where: {
          doctorId: doctor.id,
          status: "PENDING",
        },
        select: {
          id: true,
          patientId: true,
          serviceCode: true,
          serviceLabel: true,
          modality: true,
          durationMinutes: true,
          startsAt: true,
          endsAt: true,
          expiresAt: true,
          timezone: true,
          status: true,
          version: true,
          createdAt: true,
          patient: { select: { user: { select: { name: true } } } },
        },
        orderBy: { startsAt: "asc" },
        take: 100,
      }),
    ]);

  const slotsByService: Record<string, ComputedSlotOption[]> = {};
  for (const svc of services) {
    slotsByService[svc.code] = computeAvailableSlots({
      nowUtc: now,
      days: 28,
      timezone: doctor.timezone,
      service: svc,
      rules,
      exceptions,
      activeAppointments,
      maxSlots: 160,
    });
  }

  const pendingPatientIds = new Set(pendingReqs.map((r) => r.patientId));
  const nowMs = now.getTime();

  const mappedAppointments = appointments.map(mapStaffAppointment);
  const statsByPatient = new Map<
    string,
    {
      confirmedCount: number;
      completedCount: number;
      noShowCount: number;
      cancelledCount: number;
      totalInWindow: number;
      nextAppointmentAt: string | null;
      nextServiceLabel: string | null;
    }
  >();

  for (const appt of mappedAppointments) {
    let entry = statsByPatient.get(appt.patientId);
    if (!entry) {
      entry = {
        confirmedCount: 0,
        completedCount: 0,
        noShowCount: 0,
        cancelledCount: 0,
        totalInWindow: 0,
        nextAppointmentAt: null,
        nextServiceLabel: null,
      };
      statsByPatient.set(appt.patientId, entry);
    }
    entry.totalInWindow += 1;
    if (appt.status === "CONFIRMED") {
      entry.confirmedCount += 1;
      if (Date.parse(appt.endsAt) >= nowMs && !entry.nextAppointmentAt) {
        entry.nextAppointmentAt = appt.startsAt;
        entry.nextServiceLabel = appt.serviceLabel;
      }
    } else if (appt.status === "COMPLETED") {
      entry.completedCount += 1;
    } else if (appt.status === "NO_SHOW") {
      entry.noShowCount += 1;
    } else if (appt.status === "CANCELLED") {
      entry.cancelledCount += 1;
    }
  }

  return {
    ok: true,
    workspace: {
      serverNow: now.toISOString(),
      windowFromIso: windowFrom.toISOString(),
      windowUntilIso: windowUntil.toISOString(),
      doctorDisplayName: doctor.displayName,
      timezone: doctor.timezone,
      services,
      rules,
      exceptions: exceptions.map((ex) => ({
        id: ex.id,
        kind: ex.kind,
        startsAt: ex.startsAt.toISOString(),
        endsAt: ex.endsAt.toISOString(),
      })),
      patients: patients.map((p) => {
        const st = statsByPatient.get(p.id);
        return {
          id: p.id,
          name: p.user.name,
          email: p.user.email,
          createdAt: p.createdAt.toISOString(),
          confirmedCount: st?.confirmedCount ?? 0,
          completedCount: st?.completedCount ?? 0,
          noShowCount: st?.noShowCount ?? 0,
          cancelledCount: st?.cancelledCount ?? 0,
          totalInWindow: st?.totalInWindow ?? 0,
          nextAppointmentAt: st?.nextAppointmentAt ?? null,
          nextServiceLabel: st?.nextServiceLabel ?? null,
          hasPendingRequest: pendingPatientIds.has(p.id),
        };
      }),
      appointments: mappedAppointments,
      pendingRequests: pendingReqs.map((r) => ({
        id: r.id,
        patientId: r.patientId,
        patientName: r.patient.user.name,
        serviceCode: r.serviceCode,
        serviceLabel: r.serviceLabel,
        modality: r.modality,
        durationMinutes: r.durationMinutes,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        expiresAt: r.expiresAt.toISOString(),
        timezone: r.timezone,
        status: r.status,
        version: r.version,
        createdAt: r.createdAt.toISOString(),
      })),
      slotsByService,
    },
  };
}

export async function createAvailabilityEntry(
  actor: VerifiedActor,
  input:
    | { type: "RULE"; dayOfWeek: number; startMinute: number; endMinute: number }
    | { type: "EXCEPTION"; kind: "BLOCK" | "EXTRA_OPENING"; startsAt: string; endsAt: string }
): Promise<
  | { ok: true; id: string; entryType: "RULE" | "EXCEPTION" }
  | { ok: false; code: "FORBIDDEN" | "CLINIC_DOCTOR_UNAVAILABLE" }
> {
  if (!actor.roles.includes(ROLES.DOCTOR)) {
    return { ok: false, code: "FORBIDDEN" };
  }
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;

  const { doctor } = docRes;

  if (input.type === "RULE") {
    const created = await prisma.$transaction(async (tx) => {
      const rule = await tx.availabilityRule.create({
        data: {
          doctorId: doctor.id,
          dayOfWeek: input.dayOfWeek,
          startMinute: input.startMinute,
          endMinute: input.endMinute,
          timezone: doctor.timezone,
          active: true,
        },
        select: { id: true },
      });

      await recordAuditEvent(tx, {
        action: "AVAILABILITY_RULE_CREATED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        resourceType: "AvailabilityRule",
        resourceId: rule.id,
      });

      return rule.id;
    });

    return { ok: true, id: created, entryType: "RULE" };
  }

  const createdEx = await prisma.$transaction(async (tx) => {
    const ex = await tx.availabilityException.create({
      data: {
        doctorId: doctor.id,
        kind: input.kind,
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
      },
      select: { id: true },
    });

    await recordAuditEvent(tx, {
      action: "AVAILABILITY_EXCEPTION_CREATED",
      outcome: "ALLOWED",
      source: "SCHEDULING_API",
      actorUserId: actor.userId,
      resourceType: "AvailabilityException",
      resourceId: ex.id,
    });

    return ex.id;
  });

  return { ok: true, id: createdEx, entryType: "EXCEPTION" };
}

export async function updateAvailabilityException(
  actor: VerifiedActor,
  entryId: string,
  input: { startsAt: string; endsAt: string; kind?: "BLOCK" | "EXTRA_OPENING" }
): Promise<
  | { ok: true; exception: StaffExceptionDto }
  | { ok: false; code: "FORBIDDEN" | "CLINIC_DOCTOR_UNAVAILABLE" | "NOT_FOUND" }
> {
  if (!actor.roles.includes(ROLES.DOCTOR)) {
    return { ok: false, code: "FORBIDDEN" };
  }
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;

  const { doctor } = docRes;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

    const existing = await tx.availabilityException.findFirst({
      where: { id: entryId, doctorId: doctor.id },
      select: { id: true, kind: true },
    });

    if (!existing) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }

    const updated = await tx.availabilityException.update({
      where: { id: existing.id },
      data: {
        startsAt: new Date(input.startsAt),
        endsAt: new Date(input.endsAt),
        ...(input.kind ? { kind: input.kind } : {}),
      },
      select: { id: true, kind: true, startsAt: true, endsAt: true },
    });

    await recordAuditEvent(tx, {
      action: "AVAILABILITY_EXCEPTION_UPDATED",
      outcome: "ALLOWED",
      source: "SCHEDULING_API",
      actorUserId: actor.userId,
      resourceType: "AvailabilityException",
      resourceId: updated.id,
    });

    return {
      ok: true as const,
      exception: {
        id: updated.id,
        kind: updated.kind,
        startsAt: updated.startsAt.toISOString(),
        endsAt: updated.endsAt.toISOString(),
      },
    };
  });
}

export async function deleteAvailabilityEntry(
  actor: VerifiedActor,
  entryId: string
): Promise<
  | { ok: true; removedType: "RULE" | "EXCEPTION" }
  | { ok: false; code: "FORBIDDEN" | "CLINIC_DOCTOR_UNAVAILABLE" | "NOT_FOUND" }
> {
  if (!actor.roles.includes(ROLES.DOCTOR)) {
    return { ok: false, code: "FORBIDDEN" };
  }
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;

  const { doctor } = docRes;

  return prisma.$transaction(async (tx) => {
    const rule = await tx.availabilityRule.findFirst({
      where: { id: entryId, doctorId: doctor.id, active: true },
      select: { id: true },
    });

    if (rule) {
      await tx.availabilityRule.update({
        where: { id: rule.id },
        data: { active: false },
      });
      await recordAuditEvent(tx, {
        action: "AVAILABILITY_RULE_DEACTIVATED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        resourceType: "AvailabilityRule",
        resourceId: rule.id,
      });
      return { ok: true as const, removedType: "RULE" as const };
    }

    const exception = await tx.availabilityException.findFirst({
      where: { id: entryId, doctorId: doctor.id },
      select: { id: true },
    });

    if (exception) {
      await tx.availabilityException.delete({
        where: { id: exception.id },
      });
      await recordAuditEvent(tx, {
        action: "AVAILABILITY_EXCEPTION_REMOVED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        resourceType: "AvailabilityException",
        resourceId: exception.id,
      });
      return { ok: true as const, removedType: "EXCEPTION" as const };
    }

    return { ok: false as const, code: "NOT_FOUND" as const };
  });
}

export async function createStaffAppointment(
  actor: VerifiedActor,
  input: { patientId: string; serviceCode: string; startsAt: string },
  idempotencyKey: string
): Promise<
  | { ok: true; appointment: StaffAppointmentDto; replayed: boolean }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_DOCTOR_UNAVAILABLE"
        | "PATIENT_NOT_FOUND"
        | "SERVICE_NOT_FOUND"
        | "SLOT_CONFLICT";
    }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

      const existingReplay = await tx.appointment.findUnique({
        where: { idempotencyKey },
        select: {
          id: true,
          doctorId: true,
          patientId: true,
          serviceCode: true,
          serviceLabel: true,
          modality: true,
          durationMinutes: true,
          startsAt: true,
          endsAt: true,
          blockedFrom: true,
          blockedUntil: true,
          timezone: true,
          status: true,
          version: true,
          patient: { select: { user: { select: { name: true } } } },
        },
      });

      if (existingReplay) {
        if (existingReplay.doctorId !== doctor.id) {
          return { ok: false as const, code: "SLOT_CONFLICT" as const };
        }
        return {
          ok: true as const,
          appointment: mapStaffAppointment(existingReplay),
          replayed: true,
        };
      }

      const [patient, service] = await Promise.all([
        tx.patient.findUnique({
          where: { id: input.patientId },
          select: { id: true, userId: true },
        }),
        tx.appointmentService.findUnique({
          where: {
            doctorId_code: {
              doctorId: doctor.id,
              code: input.serviceCode,
            },
          },
          select: {
            id: true,
            code: true,
            label: true,
            modality: true,
            durationMinutes: true,
            slotStepMinutes: true,
            bufferBeforeMinutes: true,
            bufferAfterMinutes: true,
            active: true,
          },
        }),
      ]);

      if (!patient) {
        return { ok: false as const, code: "PATIENT_NOT_FOUND" as const };
      }
      if (!service || !service.active) {
        return { ok: false as const, code: "SERVICE_NOT_FOUND" as const };
      }

      const startsAtUtc = new Date(input.startsAt);
      const now = new Date();
      const rangeFrom = new Date(startsAtUtc.getTime() - 12 * 60 * 60_000);
      const rangeUntil = new Date(startsAtUtc.getTime() + 12 * 60 * 60_000);

      const [rules, exceptions, doctorActiveAppts, patientActiveAppts] =
        await Promise.all([
          tx.availabilityRule.findMany({
            where: { doctorId: doctor.id, active: true },
            select: { dayOfWeek: true, startMinute: true, endMinute: true, active: true },
          }),
          tx.availabilityException.findMany({
            where: {
              doctorId: doctor.id,
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { kind: true, startsAt: true, endsAt: true },
          }),
          tx.appointment.findMany({
            where: {
              doctorId: doctor.id,
              status: { not: "CANCELLED" },
              blockedUntil: { gt: rangeFrom },
              blockedFrom: { lt: rangeUntil },
            },
            select: { id: true, status: true, blockedFrom: true, blockedUntil: true },
          }),
          tx.appointment.findMany({
            where: {
              patientId: patient.id,
              status: { not: "CANCELLED" },
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { startsAt: true, endsAt: true },
          }),
        ]);

      const check = isSlotAvailableForBooking({
        startsAtUtc,
        nowUtc: now,
        timezone: doctor.timezone,
        service,
        rules,
        exceptions,
        activeAppointments: doctorActiveAppts,
      });

      if (!check.available || !check.bounds) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      for (const patAppt of patientActiveAppts) {
        if (
          intervalsOverlap(
            check.bounds.startsAt,
            check.bounds.endsAt,
            patAppt.startsAt,
            patAppt.endsAt
          )
        ) {
          return { ok: false as const, code: "SLOT_CONFLICT" as const };
        }
      }

      const created = await tx.appointment.create({
        data: {
          doctorId: doctor.id,
          patientId: patient.id,
          serviceId: service.id,
          serviceCode: service.code,
          serviceLabel: service.label,
          modality: service.modality,
          durationMinutes: service.durationMinutes,
          bufferBeforeMinutes: service.bufferBeforeMinutes,
          bufferAfterMinutes: service.bufferAfterMinutes,
          startsAt: check.bounds.startsAt,
          endsAt: check.bounds.endsAt,
          blockedFrom: check.bounds.blockedFrom,
          blockedUntil: check.bounds.blockedUntil,
          timezone: doctor.timezone,
          status: "CONFIRMED",
          version: 1,
          idempotencyKey,
          createdByUserId: actor.userId,
          events: {
            create: {
              kind: "CREATED",
              toStartsAt: check.bounds.startsAt,
              toEndsAt: check.bounds.endsAt,
              actorUserId: actor.userId,
            },
          },
        },
        select: {
          id: true,
          patientId: true,
          serviceCode: true,
          serviceLabel: true,
          modality: true,
          durationMinutes: true,
          startsAt: true,
          endsAt: true,
          blockedFrom: true,
          blockedUntil: true,
          timezone: true,
          status: true,
          version: true,
          patient: { select: { user: { select: { name: true } } } },
        },
      });

      await recordAuditEvent(tx, {
        action: "APPOINTMENT_CREATED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        subjectUserId: patient.userId,
        resourceType: "Appointment",
        resourceId: created.id,
      });

      return {
        ok: true as const,
        appointment: mapStaffAppointment(created),
        replayed: false,
      };
    });
  } catch (err) {
    if (isPgExclusionOrConflictError(err)) {
      return { ok: false, code: "SLOT_CONFLICT" };
    }
    throw err;
  }
}

export async function rescheduleStaffAppointment(
  actor: VerifiedActor,
  appointmentId: string,
  input: { startsAt: string; version: number }
): Promise<
  | { ok: true; appointment: StaffAppointmentDto }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_DOCTOR_UNAVAILABLE"
        | "NOT_FOUND"
        | "VERSION_CONFLICT"
        | "SLOT_CONFLICT"
        | "APPOINTMENT_FINALIZED"
        | "INVALID_STATUS";
    }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

      const existing = await tx.appointment.findFirst({
        where: { id: appointmentId, doctorId: doctor.id },
        select: {
          id: true,
          patientId: true,
          durationMinutes: true,
          bufferBeforeMinutes: true,
          bufferAfterMinutes: true,
          startsAt: true,
          endsAt: true,
          status: true,
          version: true,
          patient: { select: { userId: true } },
        },
      });

      if (!existing) {
        return { ok: false as const, code: "NOT_FOUND" as const };
      }

      if (existing.version !== input.version) {
        return { ok: false as const, code: "VERSION_CONFLICT" as const };
      }

      if (existing.status === "COMPLETED" || existing.status === "NO_SHOW") {
        return { ok: false as const, code: "APPOINTMENT_FINALIZED" as const };
      }

      if (existing.status !== "CONFIRMED") {
        return { ok: false as const, code: "INVALID_STATUS" as const };
      }

      const startsAtUtc = new Date(input.startsAt);
      const now = new Date();
      const rangeFrom = new Date(startsAtUtc.getTime() - 12 * 60 * 60_000);
      const rangeUntil = new Date(startsAtUtc.getTime() + 12 * 60 * 60_000);

      const [rules, exceptions, doctorActiveAppts, patientActiveAppts] =
        await Promise.all([
          tx.availabilityRule.findMany({
            where: { doctorId: doctor.id, active: true },
            select: { dayOfWeek: true, startMinute: true, endMinute: true, active: true },
          }),
          tx.availabilityException.findMany({
            where: {
              doctorId: doctor.id,
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { kind: true, startsAt: true, endsAt: true },
          }),
          tx.appointment.findMany({
            where: {
              doctorId: doctor.id,
              status: { not: "CANCELLED" },
              id: { not: existing.id },
              blockedUntil: { gt: rangeFrom },
              blockedFrom: { lt: rangeUntil },
            },
            select: { id: true, status: true, blockedFrom: true, blockedUntil: true },
          }),
          tx.appointment.findMany({
            where: {
              patientId: existing.patientId,
              status: { not: "CANCELLED" },
              id: { not: existing.id },
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { startsAt: true, endsAt: true },
          }),
        ]);

      const check = isSlotAvailableForBooking({
        startsAtUtc,
        nowUtc: now,
        timezone: doctor.timezone,
        service: {
          durationMinutes: existing.durationMinutes,
          bufferBeforeMinutes: existing.bufferBeforeMinutes,
          bufferAfterMinutes: existing.bufferAfterMinutes,
        },
        rules,
        exceptions,
        activeAppointments: doctorActiveAppts,
        excludeAppointmentId: existing.id,
      });

      if (!check.available || !check.bounds) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      for (const patAppt of patientActiveAppts) {
        if (
          intervalsOverlap(
            check.bounds.startsAt,
            check.bounds.endsAt,
            patAppt.startsAt,
            patAppt.endsAt
          )
        ) {
          return { ok: false as const, code: "SLOT_CONFLICT" as const };
        }
      }

      const updated = await tx.appointment.update({
        where: { id: existing.id },
        data: {
          startsAt: check.bounds.startsAt,
          endsAt: check.bounds.endsAt,
          blockedFrom: check.bounds.blockedFrom,
          blockedUntil: check.bounds.blockedUntil,
          updatedByUserId: actor.userId,
          version: { increment: 1 },
          events: {
            create: {
              kind: "RESCHEDULED",
              fromStartsAt: existing.startsAt,
              fromEndsAt: existing.endsAt,
              toStartsAt: check.bounds.startsAt,
              toEndsAt: check.bounds.endsAt,
              actorUserId: actor.userId,
            },
          },
        },
        select: {
          id: true,
          patientId: true,
          serviceCode: true,
          serviceLabel: true,
          modality: true,
          durationMinutes: true,
          startsAt: true,
          endsAt: true,
          blockedFrom: true,
          blockedUntil: true,
          timezone: true,
          status: true,
          version: true,
          patient: { select: { user: { select: { name: true } } } },
        },
      });

      await recordAuditEvent(tx, {
        action: "APPOINTMENT_RESCHEDULED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        subjectUserId: existing.patient.userId,
        resourceType: "Appointment",
        resourceId: updated.id,
      });

      return {
        ok: true as const,
        appointment: mapStaffAppointment(updated),
      };
    });
  } catch (err) {
    if (isPgExclusionOrConflictError(err)) {
      return { ok: false, code: "SLOT_CONFLICT" };
    }
    throw err;
  }
}

/**
 * Idempotent staff cancellation: repeating cancel on an already CANCELLED appointment
 * returns 200 with the preserved state, no extra event, and no version bump (per docs/DECISIONS.md).
 */
export async function cancelStaffAppointment(
  actor: VerifiedActor,
  appointmentId: string
): Promise<
  | { ok: true; appointment: StaffAppointmentDto; alreadyCancelled: boolean }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_DOCTOR_UNAVAILABLE"
        | "NOT_FOUND"
        | "APPOINTMENT_FINALIZED"
        | "INVALID_STATUS";
    }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

    const existing = await tx.appointment.findFirst({
      where: { id: appointmentId, doctorId: doctor.id },
      select: {
        id: true,
        patientId: true,
        serviceCode: true,
        serviceLabel: true,
        modality: true,
        durationMinutes: true,
        startsAt: true,
        endsAt: true,
        blockedFrom: true,
        blockedUntil: true,
        timezone: true,
        status: true,
        version: true,
        patient: { select: { userId: true, user: { select: { name: true } } } },
      },
    });

    if (!existing) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }

    const cancelEval = evaluateStaffCancelTransition(existing.status);
    if (!cancelEval.ok) {
      return { ok: false as const, code: cancelEval.code };
    }

    if (cancelEval.alreadyCancelled) {
      return {
        ok: true as const,
        appointment: mapStaffAppointment(existing),
        alreadyCancelled: true,
      };
    }

    const cancelled = await tx.appointment.update({
      where: { id: existing.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledByUserId: actor.userId,
        updatedByUserId: actor.userId,
        version: { increment: 1 },
        events: {
          create: {
            kind: "CANCELLED",
            fromStartsAt: existing.startsAt,
            fromEndsAt: existing.endsAt,
            toStartsAt: existing.startsAt,
            toEndsAt: existing.endsAt,
            actorUserId: actor.userId,
          },
        },
      },
      select: {
        id: true,
        patientId: true,
        serviceCode: true,
        serviceLabel: true,
        modality: true,
        durationMinutes: true,
        startsAt: true,
        endsAt: true,
        blockedFrom: true,
        blockedUntil: true,
        timezone: true,
        status: true,
        version: true,
        patient: { select: { user: { select: { name: true } } } },
      },
    });

    await recordAuditEvent(tx, {
      action: "APPOINTMENT_CANCELLED",
      outcome: "ALLOWED",
      source: "SCHEDULING_API",
      actorUserId: actor.userId,
      subjectUserId: existing.patient.userId,
      resourceType: "Appointment",
      resourceId: cancelled.id,
    });

    return {
      ok: true as const,
      appointment: mapStaffAppointment(cancelled),
      alreadyCancelled: false,
    };
  });
}

export async function recordStaffAppointmentOutcome(
  actor: VerifiedActor,
  appointmentId: string,
  input: { status: "COMPLETED" | "NO_SHOW"; version: number }
): Promise<
  | { ok: true; appointment: StaffAppointmentDto }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_DOCTOR_UNAVAILABLE"
        | "NOT_FOUND"
        | "VERSION_CONFLICT"
        | "INVALID_OUTCOME"
        | "INVALID_STATUS"
        | "ALREADY_FINALIZED"
        | "APPOINTMENT_NOT_STARTED";
    }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

    const existing = await tx.appointment.findFirst({
      where: { id: appointmentId, doctorId: doctor.id },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        status: true,
        version: true,
        patient: { select: { userId: true } },
      },
    });

    if (!existing) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }

    const evaluation = evaluateAppointmentOutcomeTransition({
      currentStatus: existing.status,
      targetStatus: input.status,
      expectedVersion: input.version,
      actualVersion: existing.version,
      startsAtUtc: existing.startsAt,
      nowUtc: new Date(),
    });

    if (!evaluation.ok) {
      return { ok: false as const, code: evaluation.code };
    }

    const updated = await tx.appointment.update({
      where: { id: existing.id },
      data: {
        status: input.status,
        updatedByUserId: actor.userId,
        version: { increment: 1 },
        events: {
          create: {
            kind: evaluation.eventKind,
            fromStartsAt: existing.startsAt,
            fromEndsAt: existing.endsAt,
            toStartsAt: existing.startsAt,
            toEndsAt: existing.endsAt,
            actorUserId: actor.userId,
          },
        },
      },
      select: {
        id: true,
        patientId: true,
        serviceCode: true,
        serviceLabel: true,
        modality: true,
        durationMinutes: true,
        startsAt: true,
        endsAt: true,
        blockedFrom: true,
        blockedUntil: true,
        timezone: true,
        status: true,
        version: true,
        patient: { select: { user: { select: { name: true } } } },
      },
    });

    await recordAuditEvent(tx, {
      action: evaluation.auditAction,
      outcome: "ALLOWED",
      source: "SCHEDULING_API",
      actorUserId: actor.userId,
      subjectUserId: existing.patient.userId,
      resourceType: "Appointment",
      resourceId: updated.id,
    });

    return {
      ok: true as const,
      appointment: mapStaffAppointment(updated),
    };
  });
}

/* ==========================================================================
   Fase 5B — Solicitações do Paciente e Fila de Decisão da Equipe
   ========================================================================== */

export async function listPendingRequestsForStaff(
  actor: VerifiedActor
): Promise<
  | { ok: true; items: StaffPendingRequestDto[] }
  | { ok: false; code: "FORBIDDEN" | "CLINIC_DOCTOR_UNAVAILABLE" }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  await expireOverduePendingRequests(prisma, doctor.id, new Date());

  const rows = await prisma.appointmentRequest.findMany({
    where: { doctorId: doctor.id, status: "PENDING" },
    select: {
      id: true,
      patientId: true,
      serviceCode: true,
      serviceLabel: true,
      modality: true,
      durationMinutes: true,
      startsAt: true,
      endsAt: true,
      expiresAt: true,
      timezone: true,
      status: true,
      version: true,
      createdAt: true,
      patient: { select: { user: { select: { name: true } } } },
    },
    orderBy: { startsAt: "asc" },
    take: 100,
  });

  return {
    ok: true,
    items: rows.map((r) => ({
      id: r.id,
      patientId: r.patientId,
      patientName: r.patient.user.name,
      serviceCode: r.serviceCode,
      serviceLabel: r.serviceLabel,
      modality: r.modality,
      durationMinutes: r.durationMinutes,
      startsAt: r.startsAt.toISOString(),
      endsAt: r.endsAt.toISOString(),
      expiresAt: r.expiresAt.toISOString(),
      timezone: r.timezone,
      status: r.status,
      version: r.version,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function approveAppointmentRequest(
  actor: VerifiedActor,
  requestId: string,
  input: { version: number }
): Promise<
  | { ok: true; appointment: StaffAppointmentDto }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_DOCTOR_UNAVAILABLE"
        | "NOT_FOUND"
        | "VERSION_CONFLICT"
        | "REQUEST_NOT_PENDING"
        | "SLOT_CONFLICT";
    }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

      const now = new Date();
      await expireOverduePendingRequests(tx, doctor.id, now);

      const req = await tx.appointmentRequest.findFirst({
        where: { id: requestId, doctorId: doctor.id },
        select: {
          id: true,
          patientId: true,
          serviceId: true,
          serviceCode: true,
          startsAt: true,
          status: true,
          version: true,
          patient: { select: { userId: true } },
        },
      });

      if (!req) {
        return { ok: false as const, code: "NOT_FOUND" as const };
      }
      if (req.version !== input.version) {
        return { ok: false as const, code: "VERSION_CONFLICT" as const };
      }
      if (req.status !== "PENDING") {
        return { ok: false as const, code: "REQUEST_NOT_PENDING" as const };
      }

      const service = await tx.appointmentService.findUnique({
        where: { id: req.serviceId },
        select: {
          id: true,
          code: true,
          label: true,
          modality: true,
          durationMinutes: true,
          slotStepMinutes: true,
          bufferBeforeMinutes: true,
          bufferAfterMinutes: true,
          active: true,
        },
      });

      if (!service || !service.active) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      const rangeFrom = new Date(req.startsAt.getTime() - 12 * 60 * 60_000);
      const rangeUntil = new Date(req.startsAt.getTime() + 12 * 60 * 60_000);

      const [rules, exceptions, doctorActiveAppts, patientActiveAppts] =
        await Promise.all([
          tx.availabilityRule.findMany({
            where: { doctorId: doctor.id, active: true },
            select: { dayOfWeek: true, startMinute: true, endMinute: true, active: true },
          }),
          tx.availabilityException.findMany({
            where: {
              doctorId: doctor.id,
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { kind: true, startsAt: true, endsAt: true },
          }),
          tx.appointment.findMany({
            where: {
              doctorId: doctor.id,
              status: { not: "CANCELLED" },
              blockedUntil: { gt: rangeFrom },
              blockedFrom: { lt: rangeUntil },
            },
            select: { id: true, status: true, blockedFrom: true, blockedUntil: true },
          }),
          tx.appointment.findMany({
            where: {
              patientId: req.patientId,
              status: { not: "CANCELLED" },
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { startsAt: true, endsAt: true },
          }),
        ]);

      const check = isSlotAvailableForBooking({
        startsAtUtc: req.startsAt,
        nowUtc: now,
        timezone: doctor.timezone,
        service,
        rules,
        exceptions,
        activeAppointments: doctorActiveAppts,
      });

      if (!check.available || !check.bounds) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      for (const patAppt of patientActiveAppts) {
        if (
          intervalsOverlap(
            check.bounds.startsAt,
            check.bounds.endsAt,
            patAppt.startsAt,
            patAppt.endsAt
          )
        ) {
          return { ok: false as const, code: "SLOT_CONFLICT" as const };
        }
      }

      const createdAppt = await tx.appointment.create({
        data: {
          doctorId: doctor.id,
          patientId: req.patientId,
          serviceId: service.id,
          serviceCode: service.code,
          serviceLabel: service.label,
          modality: service.modality,
          durationMinutes: service.durationMinutes,
          bufferBeforeMinutes: service.bufferBeforeMinutes,
          bufferAfterMinutes: service.bufferAfterMinutes,
          startsAt: check.bounds.startsAt,
          endsAt: check.bounds.endsAt,
          blockedFrom: check.bounds.blockedFrom,
          blockedUntil: check.bounds.blockedUntil,
          timezone: doctor.timezone,
          status: "CONFIRMED",
          version: 1,
          idempotencyKey: `approved-req-${req.id}-${crypto.randomUUID()}`,
          createdByUserId: actor.userId,
          events: {
            create: {
              kind: "CREATED",
              toStartsAt: check.bounds.startsAt,
              toEndsAt: check.bounds.endsAt,
              actorUserId: actor.userId,
            },
          },
        },
        select: {
          id: true,
          patientId: true,
          serviceCode: true,
          serviceLabel: true,
          modality: true,
          durationMinutes: true,
          startsAt: true,
          endsAt: true,
          blockedFrom: true,
          blockedUntil: true,
          timezone: true,
          status: true,
          version: true,
          patient: { select: { user: { select: { name: true } } } },
        },
      });

      await tx.appointmentRequest.update({
        where: { id: req.id },
        data: {
          status: "APPROVED",
          decidedByUserId: actor.userId,
          decidedAt: now,
          appointmentId: createdAppt.id,
          version: { increment: 1 },
        },
      });

      await recordAuditEvent(tx, {
        action: "APPOINTMENT_REQUEST_APPROVED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        subjectUserId: req.patient.userId,
        resourceType: "AppointmentRequest",
        resourceId: req.id,
      });

      await recordAuditEvent(tx, {
        action: "APPOINTMENT_CREATED",
        outcome: "ALLOWED",
        source: "SCHEDULING_API",
        actorUserId: actor.userId,
        subjectUserId: req.patient.userId,
        resourceType: "Appointment",
        resourceId: createdAppt.id,
      });

      return {
        ok: true as const,
        appointment: mapStaffAppointment(createdAppt),
      };
    });
  } catch (err) {
    if (isPgExclusionOrConflictError(err)) {
      return { ok: false, code: "SLOT_CONFLICT" };
    }
    throw err;
  }
}

export async function rejectAppointmentRequest(
  actor: VerifiedActor,
  requestId: string,
  input: { version: number }
): Promise<
  | { ok: true; status: "REJECTED" }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_DOCTOR_UNAVAILABLE"
        | "NOT_FOUND"
        | "VERSION_CONFLICT"
        | "REQUEST_NOT_PENDING";
    }
> {
  const prisma = getPrisma();
  const docRes = await resolveDoctorForStaff(prisma, actor);
  if (!docRes.ok) return docRes;
  const { doctor } = docRes;

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

    const now = new Date();
    await expireOverduePendingRequests(tx, doctor.id, now);

    const req = await tx.appointmentRequest.findFirst({
      where: { id: requestId, doctorId: doctor.id },
      select: {
        id: true,
        status: true,
        version: true,
        patient: { select: { userId: true } },
      },
    });

    if (!req) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }
    if (req.version !== input.version) {
      return { ok: false as const, code: "VERSION_CONFLICT" as const };
    }
    if (req.status !== "PENDING") {
      return { ok: false as const, code: "REQUEST_NOT_PENDING" as const };
    }

    await tx.appointmentRequest.update({
      where: { id: req.id },
      data: {
        status: "REJECTED",
        decidedByUserId: actor.userId,
        decidedAt: now,
        version: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      action: "APPOINTMENT_REQUEST_REJECTED",
      outcome: "ALLOWED",
      source: "SCHEDULING_API",
      actorUserId: actor.userId,
      subjectUserId: req.patient.userId,
      resourceType: "AppointmentRequest",
      resourceId: req.id,
    });

    return { ok: true as const, status: "REJECTED" as const };
  });
}

/* ==========================================================================
   Portal do Paciente — Escopo estritamente derivado de Patient.userId === actor.userId
   ========================================================================== */

export async function getPatientPortalSchedulingView(
  actor: VerifiedActor
): Promise<
  | { ok: true; view: PatientSchedulingViewDto }
  | { ok: false; code: "FORBIDDEN" | "PATIENT_PROFILE_MISSING" }
> {
  if (
    !canAccess(actor, PERMISSIONS.PATIENT_PORTAL, { patientUserId: actor.userId }) ||
    !canAccess(actor, PERMISSIONS.APPOINTMENT_READ, { patientUserId: actor.userId })
  ) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });

  if (!patient) {
    return { ok: false, code: "PATIENT_PROFILE_MISSING" };
  }

  const doctor = await resolveSingleClinicDoctor(prisma);
  const now = new Date();
  if (doctor) {
    await expireOverduePendingRequests(prisma, doctor.id, now);
  }

  const [upcomingRows, historyRows, ownRequests] = await Promise.all([
    prisma.appointment.findMany({
      where: {
        patientId: patient.id,
        status: "CONFIRMED",
        startsAt: { gte: now },
      },
      select: {
        id: true,
        serviceLabel: true,
        modality: true,
        status: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        version: true,
      },
      orderBy: { startsAt: "asc" },
      take: 50,
    }),
    prisma.appointment.findMany({
      where: {
        patientId: patient.id,
        OR: [{ status: { not: "CONFIRMED" } }, { startsAt: { lt: now } }],
      },
      select: {
        id: true,
        serviceLabel: true,
        modality: true,
        status: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        version: true,
      },
      orderBy: [{ updatedAt: "desc" }, { startsAt: "desc" }],
      take: 100,
    }),
    prisma.appointmentRequest.findMany({
      where: { patientId: patient.id },
      select: {
        id: true,
        serviceLabel: true,
        modality: true,
        status: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        version: true,
        createdAt: true,
      },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  const toPatientDto = (appt: {
    id: string;
    serviceLabel: string;
    modality: "IN_PERSON" | "ONLINE";
    status: "CONFIRMED" | "CANCELLED" | "COMPLETED" | "NO_SHOW";
    startsAt: Date;
    endsAt: Date;
    timezone: string;
    version: number;
  }): PatientAppointmentDto => ({
    id: appt.id,
    serviceLabel: appt.serviceLabel,
    modality: appt.modality,
    status: appt.status,
    startsAt: appt.startsAt.toISOString(),
    endsAt: appt.endsAt.toISOString(),
    timezone: appt.timezone,
    version: appt.version,
  });

  const upcomingAppointments: PatientAppointmentDto[] = upcomingRows.map(toPatientDto);
  const recentHistory: PatientAppointmentDto[] = historyRows.map(toPatientDto);

  let services: ServiceCatalogDto[] = [];
  const slotsByService: Record<string, ComputedSlotOption[]> = {};

  if (doctor) {
    const windowUntil = new Date(now.getTime() + 22 * 24 * 60 * 60_000);
    const [svcRows, rules, exceptions, doctorActiveAppts, pendingDoctorRequests] =
      await Promise.all([
        prisma.appointmentService.findMany({
          where: { doctorId: doctor.id, active: true },
          select: {
            code: true,
            label: true,
            modality: true,
            durationMinutes: true,
            slotStepMinutes: true,
            bufferBeforeMinutes: true,
            bufferAfterMinutes: true,
          },
          orderBy: { label: "asc" },
        }),
        prisma.availabilityRule.findMany({
          where: { doctorId: doctor.id, active: true },
          select: { dayOfWeek: true, startMinute: true, endMinute: true, active: true },
        }),
        prisma.availabilityException.findMany({
          where: { doctorId: doctor.id, endsAt: { gt: now }, startsAt: { lt: windowUntil } },
          select: { kind: true, startsAt: true, endsAt: true },
        }),
        prisma.appointment.findMany({
          where: {
            doctorId: doctor.id,
            status: { not: "CANCELLED" },
            blockedUntil: { gt: now },
            blockedFrom: { lt: windowUntil },
          },
          select: { id: true, status: true, blockedFrom: true, blockedUntil: true },
        }),
        prisma.appointmentRequest.findMany({
          where: {
            doctorId: doctor.id,
            status: "PENDING",
            startsAt: { gt: now, lt: windowUntil },
          },
          select: { startsAt: true },
        }),
      ]);

    const pendingStartsSet = new Set(
      pendingDoctorRequests.map((r) => r.startsAt.toISOString())
    );
    const patientBusyWindows = [...upcomingRows, ...historyRows]
      .filter((a) => a.status !== "CANCELLED" && a.endsAt.getTime() > now.getTime())
      .map((a) => ({ startsAt: a.startsAt, endsAt: a.endsAt }));
    services = svcRows;

    for (const svc of services) {
      const rawSlots = computeAvailableSlots({
        nowUtc: now,
        days: 21,
        timezone: doctor.timezone,
        service: svc,
        rules,
        exceptions,
        activeAppointments: doctorActiveAppts,
        maxSlots: 80,
      });
      slotsByService[svc.code] = rawSlots.filter((s) => {
        if (pendingStartsSet.has(s.startsAt)) return false;
        const slotStart = new Date(s.startsAt);
        const slotEnd = new Date(s.endsAt);
        return !patientBusyWindows.some((w) =>
          intervalsOverlap(slotStart, slotEnd, w.startsAt, w.endsAt)
        );
      });
    }
  }

  return {
    ok: true,
    view: {
      timezone: doctor?.timezone ?? "America/Sao_Paulo",
      services,
      slotsByService,
      upcomingAppointments,
      recentHistory: recentHistory.slice(0, 80),
      requests: ownRequests.map((r) => ({
        id: r.id,
        serviceLabel: r.serviceLabel,
        modality: r.modality,
        status: r.status,
        startsAt: r.startsAt.toISOString(),
        endsAt: r.endsAt.toISOString(),
        timezone: r.timezone,
        version: r.version,
        createdAt: r.createdAt.toISOString(),
      })),
    },
  };
}

export async function createPatientAppointmentRequest(
  actor: VerifiedActor,
  input: { serviceCode: string; startsAt: string },
  idempotencyKey: string
): Promise<
  | { ok: true; request: PatientRequestDto; replayed: boolean }
  | {
      ok: false;
      code:
        | "FORBIDDEN"
        | "CLINIC_UNAVAILABLE"
        | "SERVICE_NOT_FOUND"
        | "PATIENT_HAS_PENDING_REQUEST"
        | "SLOT_CONFLICT";
    }
> {
  if (!canAccess(actor, PERMISSIONS.APPOINTMENT_REQUEST, { patientUserId: actor.userId })) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const [patient, doctor] = await Promise.all([
    prisma.patient.findUnique({
      where: { userId: actor.userId },
      select: { id: true },
    }),
    resolveSingleClinicDoctor(prisma),
  ]);

  if (!patient || !doctor) {
    return { ok: false, code: "CLINIC_UNAVAILABLE" };
  }

  try {
    return await prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${doctor.id}))`;

      const now = new Date();
      await expireOverduePendingRequests(tx, doctor.id, now);

      const existingReplay = await tx.appointmentRequest.findUnique({
        where: { idempotencyKey },
        select: {
          id: true,
          patientId: true,
          serviceLabel: true,
          modality: true,
          status: true,
          startsAt: true,
          endsAt: true,
          timezone: true,
          version: true,
          createdAt: true,
        },
      });

      if (existingReplay) {
        if (existingReplay.patientId !== patient.id) {
          return { ok: false as const, code: "SLOT_CONFLICT" as const };
        }
        return {
          ok: true as const,
          request: {
            id: existingReplay.id,
            serviceLabel: existingReplay.serviceLabel,
            modality: existingReplay.modality,
            status: existingReplay.status,
            startsAt: existingReplay.startsAt.toISOString(),
            endsAt: existingReplay.endsAt.toISOString(),
            timezone: existingReplay.timezone,
            version: existingReplay.version,
            createdAt: existingReplay.createdAt.toISOString(),
          },
          replayed: true,
        };
      }

      const existingPatientPending = await tx.appointmentRequest.findFirst({
        where: { patientId: patient.id, status: "PENDING" },
        select: { id: true },
      });

      if (existingPatientPending) {
        return { ok: false as const, code: "PATIENT_HAS_PENDING_REQUEST" as const };
      }

      const service = await tx.appointmentService.findUnique({
        where: {
          doctorId_code: {
            doctorId: doctor.id,
            code: input.serviceCode,
          },
        },
        select: {
          id: true,
          code: true,
          label: true,
          modality: true,
          durationMinutes: true,
          slotStepMinutes: true,
          bufferBeforeMinutes: true,
          bufferAfterMinutes: true,
          active: true,
        },
      });

      if (!service || !service.active) {
        return { ok: false as const, code: "SERVICE_NOT_FOUND" as const };
      }

      const startsAtUtc = new Date(input.startsAt);
      const rangeFrom = new Date(startsAtUtc.getTime() - 12 * 60 * 60_000);
      const rangeUntil = new Date(startsAtUtc.getTime() + 12 * 60 * 60_000);

      const [rules, exceptions, doctorActiveAppts, slotPending, patientActiveAppts] =
        await Promise.all([
          tx.availabilityRule.findMany({
            where: { doctorId: doctor.id, active: true },
            select: { dayOfWeek: true, startMinute: true, endMinute: true, active: true },
          }),
          tx.availabilityException.findMany({
            where: {
              doctorId: doctor.id,
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { kind: true, startsAt: true, endsAt: true },
          }),
          tx.appointment.findMany({
            where: {
              doctorId: doctor.id,
              status: { not: "CANCELLED" },
              blockedUntil: { gt: rangeFrom },
              blockedFrom: { lt: rangeUntil },
            },
            select: { id: true, status: true, blockedFrom: true, blockedUntil: true },
          }),
          tx.appointmentRequest.findFirst({
            where: {
              doctorId: doctor.id,
              startsAt: startsAtUtc,
              status: "PENDING",
            },
            select: { id: true },
          }),
          tx.appointment.findMany({
            where: {
              patientId: patient.id,
              status: { not: "CANCELLED" },
              endsAt: { gt: rangeFrom },
              startsAt: { lt: rangeUntil },
            },
            select: { startsAt: true, endsAt: true },
          }),
        ]);

      if (slotPending) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      const check = isSlotAvailableForBooking({
        startsAtUtc,
        nowUtc: now,
        timezone: doctor.timezone,
        service,
        rules,
        exceptions,
        activeAppointments: doctorActiveAppts,
      });

      if (!check.available || !check.bounds) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      const { startsAt: reqStartsAt, endsAt: reqEndsAt } = check.bounds;
      const overlapsOwnAppointment = patientActiveAppts.some((patAppt) =>
        intervalsOverlap(reqStartsAt, reqEndsAt, patAppt.startsAt, patAppt.endsAt)
      );

      if (overlapsOwnAppointment) {
        return { ok: false as const, code: "SLOT_CONFLICT" as const };
      }

      const created = await tx.appointmentRequest.create({
        data: {
          doctorId: doctor.id,
          patientId: patient.id,
          serviceId: service.id,
          serviceCode: service.code,
          serviceLabel: service.label,
          modality: service.modality,
          durationMinutes: service.durationMinutes,
          startsAt: check.bounds.startsAt,
          endsAt: check.bounds.endsAt,
          expiresAt: check.bounds.startsAt,
          timezone: doctor.timezone,
          status: "PENDING",
          version: 1,
          idempotencyKey,
          requestedByUserId: actor.userId,
        },
        select: {
          id: true,
          serviceLabel: true,
          modality: true,
          status: true,
          startsAt: true,
          endsAt: true,
          timezone: true,
          version: true,
          createdAt: true,
        },
      });

      await recordAuditEvent(tx, {
        action: "APPOINTMENT_REQUEST_CREATED",
        outcome: "ALLOWED",
        source: "PATIENT_PORTAL",
        actorUserId: actor.userId,
        subjectUserId: actor.userId,
        resourceType: "AppointmentRequest",
        resourceId: created.id,
      });

      return {
        ok: true as const,
        request: {
          id: created.id,
          serviceLabel: created.serviceLabel,
          modality: created.modality,
          status: created.status,
          startsAt: created.startsAt.toISOString(),
          endsAt: created.endsAt.toISOString(),
          timezone: created.timezone,
          version: created.version,
          createdAt: created.createdAt.toISOString(),
        },
        replayed: false,
      };
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { ok: false, code: "SLOT_CONFLICT" };
    }
    throw err;
  }
}

export async function withdrawPatientAppointmentRequest(
  actor: VerifiedActor,
  requestId: string,
  input: { version: number }
): Promise<
  | { ok: true; status: "WITHDRAWN" }
  | {
      ok: false;
      code: "FORBIDDEN" | "NOT_FOUND" | "VERSION_CONFLICT" | "REQUEST_NOT_PENDING";
    }
> {
  if (
    !canAccess(actor, PERMISSIONS.APPOINTMENT_REQUEST_CANCEL, {
      patientUserId: actor.userId,
    })
  ) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });

  if (!patient) {
    return { ok: false, code: "FORBIDDEN" };
  }

  return prisma.$transaction(async (tx) => {
    const req = await tx.appointmentRequest.findFirst({
      where: { id: requestId, patientId: patient.id },
      select: { id: true, doctorId: true, status: true, version: true },
    });

    if (!req) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${req.doctorId}))`;

    if (req.version !== input.version) {
      return { ok: false as const, code: "VERSION_CONFLICT" as const };
    }

    if (req.status !== "PENDING") {
      return { ok: false as const, code: "REQUEST_NOT_PENDING" as const };
    }

    await tx.appointmentRequest.update({
      where: { id: req.id },
      data: {
        status: "WITHDRAWN",
        decidedByUserId: actor.userId,
        decidedAt: new Date(),
        version: { increment: 1 },
      },
    });

    await recordAuditEvent(tx, {
      action: "APPOINTMENT_REQUEST_WITHDRAWN",
      outcome: "ALLOWED",
      source: "PATIENT_PORTAL",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "AppointmentRequest",
      resourceId: req.id,
    });

    return { ok: true as const, status: "WITHDRAWN" as const };
  });
}

export async function cancelPatientOwnAppointment(
  actor: VerifiedActor,
  appointmentId: string,
  input: { version: number }
): Promise<
  | { ok: true; status: "CANCELLED" }
  | {
      ok: false;
      code: "FORBIDDEN" | "NOT_FOUND" | "VERSION_CONFLICT" | "CANNOT_CANCEL";
    }
> {
  if (!canAccess(actor, PERMISSIONS.APPOINTMENT_CANCEL, { patientUserId: actor.userId })) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const patient = await prisma.patient.findUnique({
    where: { userId: actor.userId },
    select: { id: true },
  });

  if (!patient) {
    return { ok: false, code: "FORBIDDEN" };
  }

  return prisma.$transaction(async (tx) => {
    const appt = await tx.appointment.findFirst({
      where: { id: appointmentId, patientId: patient.id },
      select: {
        id: true,
        doctorId: true,
        startsAt: true,
        endsAt: true,
        status: true,
        version: true,
      },
    });

    if (!appt) {
      return { ok: false as const, code: "NOT_FOUND" as const };
    }

    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${appt.doctorId}))`;

    if (appt.version !== input.version) {
      return { ok: false as const, code: "VERSION_CONFLICT" as const };
    }

    if (appt.status !== "CONFIRMED" || appt.startsAt.getTime() <= Date.now()) {
      return { ok: false as const, code: "CANNOT_CANCEL" as const };
    }

    await tx.appointment.update({
      where: { id: appt.id },
      data: {
        status: "CANCELLED",
        cancelledAt: new Date(),
        cancelledByUserId: actor.userId,
        updatedByUserId: actor.userId,
        version: { increment: 1 },
        events: {
          create: {
            kind: "CANCELLED",
            fromStartsAt: appt.startsAt,
            fromEndsAt: appt.endsAt,
            toStartsAt: appt.startsAt,
            toEndsAt: appt.endsAt,
            actorUserId: actor.userId,
          },
        },
      },
    });

    await recordAuditEvent(tx, {
      action: "APPOINTMENT_CANCELLED",
      outcome: "ALLOWED",
      source: "PATIENT_PORTAL",
      actorUserId: actor.userId,
      subjectUserId: actor.userId,
      resourceType: "Appointment",
      resourceId: appt.id,
    });

    return { ok: true as const, status: "CANCELLED" as const };
  });
}
