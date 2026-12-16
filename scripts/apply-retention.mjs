import { pathToFileURL } from "node:url";
import { Prisma, PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

export const RETENTION_CONFIRM_TOKEN = "RETENCAO";

export const RETENTION_POLICY = Object.freeze({
  ephemeral: Object.freeze({
    sessions: "purge_when_expired",
    verifications: "purge_when_expired",
    apiRateLimits: "purge_when_expired",
  }),
  auditEvents: Object.freeze({
    decisionId: "D3",
    retentionYears: 5,
    automaticPurge: false,
  }),
  appointments: Object.freeze({
    decisionId: "D3",
    retentionYears: 20,
    automaticPurge: false,
  }),
  editorial: Object.freeze({
    decisionId: "D3",
    retention: "permanent",
    automaticPurge: false,
  }),
  appointmentRequests: Object.freeze({
    decisionId: "D7",
    status: "pending_approval",
    proposedRetentionYears: 5,
    automaticPurge: false,
  }),
});

/**
 * Parses CLI flags for retention:apply.
 * Defaults to safe read-only dry-run unless `--confirm RETENCAO` is explicitly provided.
 */
export function parseRetentionArgs(argv = []) {
  let dryRunExplicit = false;
  let confirmValue = null;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      dryRunExplicit = true;
      continue;
    }
    if (arg === "--confirm") {
      confirmValue = argv[i + 1] ?? "";
      i += 1;
      continue;
    }
    const err = new Error("UNKNOWN_RETENTION_FLAG");
    err.code = "UNKNOWN_RETENTION_FLAG";
    throw err;
  }

  if (dryRunExplicit && confirmValue !== null) {
    const err = new Error("CONFLICTING_RETENTION_FLAGS");
    err.code = "CONFLICTING_RETENTION_FLAGS";
    throw err;
  }

  if (confirmValue !== null) {
    if (confirmValue !== RETENTION_CONFIRM_TOKEN) {
      const err = new Error("CONFIRMATION_REQUIRED");
      err.code = "CONFIRMATION_REQUIRED";
      throw err;
    }
    return { mode: "apply", apply: true };
  }

  return { mode: "dry-run", apply: false };
}

function yearsAgo(baseDate, years) {
  const copy = new Date(baseDate.getTime());
  copy.setUTCFullYear(copy.getUTCFullYear() - years);
  return copy;
}

export async function runRetention(argv = process.argv.slice(2)) {
  const parsed = parseRetentionArgs(argv);
  loadLocalEnvFile();

  if (process.env.VERCEL_ENV === "production") {
    const err = new Error("RETENTION_FORBIDDEN_IN_PRODUCTION");
    err.code = "RETENTION_FORBIDDEN_IN_PRODUCTION";
    throw err;
  }

  assertLocalDatabaseUrl();

  const prisma = new PrismaClient({ log: [] });
  const now = new Date();
  const fiveYearsCutoff = yearsAgo(now, 5);
  const twentyYearsCutoff = yearsAgo(now, 20);

  try {
    if (!parsed.apply) {
      return await prisma.$transaction(
        async (tx) => {
          await tx.$executeRawUnsafe("SET TRANSACTION READ ONLY");

          const [
            expiredSessions,
            expiredVerifications,
            expiredApiRateLimits,
            overduePendingRequests,
            appointmentsTotal,
            appointmentsBeyond20Years,
            appointmentEventsTotal,
            appointmentRequestsTotal,
            auditEventsTotal,
            auditEventsBeyond5Years,
          ] = await Promise.all([
            tx.session.count({ where: { expiresAt: { lt: now } } }),
            tx.verification.count({ where: { expiresAt: { lt: now } } }),
            tx.apiRateLimit.count({ where: { resetAt: { lt: now } } }),
            tx.appointmentRequest.count({
              where: { status: "PENDING", expiresAt: { lte: now } },
            }),
            tx.appointment.count(),
            tx.appointment.count({ where: { createdAt: { lt: twentyYearsCutoff } } }),
            tx.appointmentEvent.count(),
            tx.appointmentRequest.count(),
            tx.auditEvent.count(),
            tx.auditEvent.count({ where: { createdAt: { lt: fiveYearsCutoff } } }),
          ]);

          return {
            status: "dry_run",
            mode: "dry-run",
            executedOnDate: now.toISOString().slice(0, 10),
            policy: RETENTION_POLICY,
            eligibleEphemeral: {
              expiredSessions,
              expiredVerifications,
              expiredApiRateLimits,
            },
            overduePendingRequestsToTransition: overduePendingRequests,
            purged: {
              sessions: 0,
              verifications: 0,
              apiRateLimits: 0,
            },
            transitionedPendingRequests: 0,
            preservedGuardedRecords: {
              appointmentsTotal,
              appointmentsBeyond20Years,
              appointmentEventsTotal,
              appointmentRequestsTotal,
              auditEventsTotal,
              auditEventsBeyond5Years,
            },
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead,
        }
      );
    }

    return await prisma.$transaction(async (tx) => {
      const overdueRequests = await tx.appointmentRequest.findMany({
        where: { status: "PENDING", expiresAt: { lte: now } },
        select: {
          id: true,
          patient: { select: { userId: true } },
        },
      });

      let transitionedPendingRequests = 0;
      for (const reqItem of overdueRequests) {
        const updated = await tx.appointmentRequest.updateMany({
          where: { id: reqItem.id, status: "PENDING" },
          data: {
            status: "EXPIRED",
            decidedAt: now,
            version: { increment: 1 },
          },
        });
        if (updated.count > 0) {
          transitionedPendingRequests += 1;
          await tx.auditEvent.create({
            data: {
              action: "APPOINTMENT_REQUEST_EXPIRED",
              outcome: "ALLOWED",
              source: "SYSTEM_EXPIRY",
              subjectUserId: reqItem.patient.userId,
              resourceType: "AppointmentRequest",
              resourceId: reqItem.id,
            },
          });
        }
      }

      const [deletedSessions, deletedVerifications, deletedApiRateLimits] = await Promise.all([
        tx.session.deleteMany({ where: { expiresAt: { lt: now } } }),
        tx.verification.deleteMany({ where: { expiresAt: { lt: now } } }),
        tx.apiRateLimit.deleteMany({ where: { resetAt: { lt: now } } }),
      ]);

      await tx.auditEvent.create({
        data: {
          action: "RETENTION_EPHEMERAL_PURGED",
          outcome: "ALLOWED",
          source: "TRUSTED_CLI",
          resourceType: "RetentionPolicy",
        },
      });

      const [
        appointmentsTotal,
        appointmentsBeyond20Years,
        appointmentEventsTotal,
        appointmentRequestsTotal,
        auditEventsTotal,
        auditEventsBeyond5Years,
      ] = await Promise.all([
        tx.appointment.count(),
        tx.appointment.count({ where: { createdAt: { lt: twentyYearsCutoff } } }),
        tx.appointmentEvent.count(),
        tx.appointmentRequest.count(),
        tx.auditEvent.count(),
        tx.auditEvent.count({ where: { createdAt: { lt: fiveYearsCutoff } } }),
      ]);

      return {
        status: "applied",
        mode: "apply",
        executedOnDate: now.toISOString().slice(0, 10),
        policy: RETENTION_POLICY,
        purged: {
          sessions: deletedSessions.count,
          verifications: deletedVerifications.count,
          apiRateLimits: deletedApiRateLimits.count,
        },
        transitionedPendingRequests,
        preservedGuardedRecords: {
          appointmentsTotal,
          appointmentsBeyond20Years,
          appointmentEventsTotal,
          appointmentRequestsTotal,
          auditEventsTotal,
          auditEventsBeyond5Years,
        },
      };
    });
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

async function main() {
  try {
    const result = await runRetention(process.argv.slice(2));
    console.log(JSON.stringify(result, null, 2));
    process.exit(0);
  } catch (err) {
    const safeCode =
      typeof err?.code === "string" && /^[A-Z0-9_]+$/.test(err.code)
        ? err.code
        : "RETENTION_FAILED";
    console.log(JSON.stringify({ status: "error", code: safeCode }));
    process.exit(1);
  }
}

const isMain =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isMain) {
  main();
}
