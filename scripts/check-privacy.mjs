import { pathToFileURL } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Computes integer age in days of the oldest record timestamp without ever exposing
 * the underlying timestamp. Returns null when there are no records.
 */
export function computeOldestAgeDays(oldestDate, nowMs = Date.now()) {
  if (!oldestDate) return null;
  const ts = oldestDate instanceof Date ? oldestDate.getTime() : new Date(oldestDate).getTime();
  if (!Number.isFinite(ts)) return null;
  return Math.max(0, Math.floor((nowMs - ts) / MS_PER_DAY));
}

/**
 * Evaluates aggregate consistency invariants for D3, D5, and D6 without PII.
 */
export function evaluatePrivacyConsistency({
  doctorsCount,
  doctorRolesWithoutProfile,
  patientRolesWithoutProfile,
  appointmentsWithoutEvents,
  approvedRequestsWithoutAppointment,
  auditEventsWithEmailMarker,
}) {
  return {
    singleOrZeroDoctor: doctorsCount <= 1,
    everyDoctorRoleHasProfile: doctorRolesWithoutProfile === 0,
    everyPatientRoleHasProfile: patientRolesWithoutProfile === 0,
    everyAppointmentHasEvent: appointmentsWithoutEvents === 0,
    approvedRequestsLinkedToAppointment: approvedRequestsWithoutAppointment === 0,
    auditFreeOfEmailMarkers: auditEventsWithEmailMarker === 0,
  };
}

export async function runPrivacyCheck() {
  loadLocalEnvFile();

  if (process.env.VERCEL_ENV === "production") {
    const err = new Error("PRIVACY_CHECK_LOCAL_ONLY");
    err.code = "PRIVACY_CHECK_LOCAL_ONLY";
    throw err;
  }

  assertLocalDatabaseUrl();

  const prisma = new PrismaClient({ log: [] });
  const now = new Date();
  const nowMs = now.getTime();

  try {
    const report = await prisma.$transaction(
      async (tx) => {
        await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");

        const [
          userAgg,
          accountTotal,
          accountWithPassword,
          accountMin,
          sessionTotal,
          sessionExpired,
          sessionMin,
          verificationTotal,
          verificationExpired,
          verificationMin,
          rateLimitProviderTotal,
          apiRateLimitTotal,
          apiRateLimitExpired,
          userRoleAgg,
          doctorsCount,
          patientsCount,
          careAssignmentsCount,
          serviceAgg,
          availabilityRulesCount,
          availabilityExceptionsCount,
          appointmentAgg,
          appointmentsConfirmed,
          appointmentsCancelled,
          appointmentsCompleted,
          appointmentsNoShow,
          appointmentEventsCount,
          requestAgg,
          requestsPending,
          requestsPendingPastExpiry,
          requestsApproved,
          requestsRejected,
          requestsWithdrawn,
          requestsExpired,
          auditAgg,
          auditAllowed,
          auditDenied,
          auditFailed,
          articleAgg,
          publishedArticlesCount,
          articleBlocksCount,
          clinicSettingsCount,
          doctorRolesWithoutProfileRows,
          patientRolesWithoutProfileRows,
          appointmentsWithoutEventRows,
          approvedWithoutAppointment,
          auditEmailMarkerRows,
        ] = await Promise.all([
          tx.user.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.account.count(),
          tx.account.count({ where: { password: { not: null } } }),
          tx.account.aggregate({ _min: { createdAt: true } }),
          tx.session.count(),
          tx.session.count({ where: { expiresAt: { lt: now } } }),
          tx.session.aggregate({ _min: { createdAt: true } }),
          tx.verification.count(),
          tx.verification.count({ where: { expiresAt: { lt: now } } }),
          tx.verification.aggregate({ _min: { createdAt: true } }),
          tx.rateLimit.count(),
          tx.apiRateLimit.count(),
          tx.apiRateLimit.count({ where: { resetAt: { lt: now } } }),
          tx.userRole.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.doctor.count(),
          tx.patient.count(),
          tx.careAssignment.count(),
          tx.appointmentService.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.availabilityRule.count(),
          tx.availabilityException.count(),
          tx.appointment.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.appointment.count({ where: { status: "CONFIRMED" } }),
          tx.appointment.count({ where: { status: "CANCELLED" } }),
          tx.appointment.count({ where: { status: "COMPLETED" } }),
          tx.appointment.count({ where: { status: "NO_SHOW" } }),
          tx.appointmentEvent.count(),
          tx.appointmentRequest.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.appointmentRequest.count({ where: { status: "PENDING" } }),
          tx.appointmentRequest.count({
            where: { status: "PENDING", expiresAt: { lte: now } },
          }),
          tx.appointmentRequest.count({ where: { status: "APPROVED" } }),
          tx.appointmentRequest.count({ where: { status: "REJECTED" } }),
          tx.appointmentRequest.count({ where: { status: "WITHDRAWN" } }),
          tx.appointmentRequest.count({ where: { status: "EXPIRED" } }),
          tx.auditEvent.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.auditEvent.count({ where: { outcome: "ALLOWED" } }),
          tx.auditEvent.count({ where: { outcome: "DENIED" } }),
          tx.auditEvent.count({ where: { outcome: "FAILED" } }),
          tx.article.aggregate({ _count: { _all: true }, _min: { createdAt: true } }),
          tx.article.count({ where: { status: "PUBLISHED" } }),
          tx.articleBlock.count(),
          tx.clinicSettings.count(),
          tx.$queryRaw`
            SELECT COUNT(*)::int AS missing
            FROM "UserRole" ur
            LEFT JOIN "Doctor" d ON d."userId" = ur."userId"
            WHERE ur."role" = 'DOCTOR' AND d."id" IS NULL
          `,
          tx.$queryRaw`
            SELECT COUNT(*)::int AS missing
            FROM "UserRole" ur
            LEFT JOIN "Patient" p ON p."userId" = ur."userId"
            WHERE ur."role" = 'PATIENT' AND p."id" IS NULL
          `,
          tx.$queryRaw`
            SELECT COUNT(*)::int AS missing
            FROM "Appointment" a
            LEFT JOIN "AppointmentEvent" e ON e."appointmentId" = a."id"
            WHERE e."id" IS NULL
          `,
          tx.appointmentRequest.count({
            where: { status: "APPROVED", appointmentId: null },
          }),
          tx.$queryRaw`
            SELECT COUNT(*)::int AS matches
            FROM "AuditEvent"
            WHERE "action" LIKE '%@%'
               OR "source" LIKE '%@%'
               OR COALESCE("resourceType", '') LIKE '%@%'
               OR COALESCE("resourceId", '') LIKE '%@%'
          `,
        ]);

        const consistency = evaluatePrivacyConsistency({
          doctorsCount,
          doctorRolesWithoutProfile: doctorRolesWithoutProfileRows[0]?.missing ?? 0,
          patientRolesWithoutProfile: patientRolesWithoutProfileRows[0]?.missing ?? 0,
          appointmentsWithoutEvents: appointmentsWithoutEventRows[0]?.missing ?? 0,
          approvedRequestsWithoutAppointment: approvedWithoutAppointment,
          auditEventsWithEmailMarker: auditEmailMarkerRows[0]?.matches ?? 0,
        });

        const ok = Object.values(consistency).every(Boolean);

        return {
          status: ok ? "ready" : "attention",
          readOnly: true,
          generatedOnDate: now.toISOString().slice(0, 10),
          consistency,
          categories: {
            users: {
              total: userAgg._count._all,
              oldestAgeDays: computeOldestAgeDays(userAgg._min.createdAt, nowMs),
            },
            accounts: {
              total: accountTotal,
              withPasswordHash: accountWithPassword,
              oldestAgeDays: computeOldestAgeDays(accountMin._min.createdAt, nowMs),
            },
            sessions: {
              total: sessionTotal,
              active: Math.max(0, sessionTotal - sessionExpired),
              expired: sessionExpired,
              oldestAgeDays: computeOldestAgeDays(sessionMin._min.createdAt, nowMs),
            },
            verifications: {
              total: verificationTotal,
              expired: verificationExpired,
              oldestAgeDays: computeOldestAgeDays(verificationMin._min.createdAt, nowMs),
            },
            rateLimits: {
              providerTotal: rateLimitProviderTotal,
              apiTotal: apiRateLimitTotal,
              apiExpired: apiRateLimitExpired,
            },
            rolesAndProfiles: {
              userRoles: userRoleAgg._count._all,
              doctors: doctorsCount,
              patients: patientsCount,
              careAssignments: careAssignmentsCount,
              oldestRoleAgeDays: computeOldestAgeDays(userRoleAgg._min.createdAt, nowMs),
            },
            schedulingCatalog: {
              services: serviceAgg._count._all,
              availabilityRules: availabilityRulesCount,
              availabilityExceptions: availabilityExceptionsCount,
              oldestServiceAgeDays: computeOldestAgeDays(serviceAgg._min.createdAt, nowMs),
            },
            appointments: {
              total: appointmentAgg._count._all,
              confirmed: appointmentsConfirmed,
              cancelled: appointmentsCancelled,
              completed: appointmentsCompleted,
              noShow: appointmentsNoShow,
              events: appointmentEventsCount,
              oldestAgeDays: computeOldestAgeDays(appointmentAgg._min.createdAt, nowMs),
            },
            appointmentRequests: {
              total: requestAgg._count._all,
              pending: requestsPending,
              pendingPastExpiry: requestsPendingPastExpiry,
              approved: requestsApproved,
              rejected: requestsRejected,
              withdrawn: requestsWithdrawn,
              expired: requestsExpired,
              oldestAgeDays: computeOldestAgeDays(requestAgg._min.createdAt, nowMs),
            },
            auditEvents: {
              total: auditAgg._count._all,
              allowed: auditAllowed,
              denied: auditDenied,
              failed: auditFailed,
              oldestAgeDays: computeOldestAgeDays(auditAgg._min.createdAt, nowMs),
            },
            editorial: {
              articles: articleAgg._count._all,
              publishedArticles: publishedArticlesCount,
              articleBlocks: articleBlocksCount,
              oldestAgeDays: computeOldestAgeDays(articleAgg._min.createdAt, nowMs),
            },
            institutionalSettings: {
              records: clinicSettingsCount,
            },
          },
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
      }
    );

    return report;
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function main() {
  try {
    const report = await runPrivacyCheck();
    console.log(JSON.stringify(report, null, 2));
    process.exit(report.status === "ready" ? 0 : 1);
  } catch (err) {
    const safeCode =
      typeof err?.code === "string" && /^[A-Z0-9_]+$/.test(err.code)
        ? err.code
        : "PRIVACY_CHECK_FAILED";
    console.log(JSON.stringify({ status: "error", code: safeCode }));
    process.exit(1);
  }
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  main();
}
