import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    assertLocalDatabaseUrl();
  }

  const prisma = new PrismaClient({ log: [] });
  try {
    const [
      doctorCount,
      timezoneInvalidCount,
      servicesCount,
      appointmentsTotal,
      appointmentsConfirmed,
      appointmentsCancelled,
      appointmentsCompleted,
      appointmentsNoShow,
      requestsTotal,
      requestsPending,
      eventsCount,
      overlapCountRows,
      missingEventRows,
    ] = await Promise.all([
      prisma.doctor.count(),
      prisma.doctor.count({ where: { timezone: { not: "America/Sao_Paulo" } } }),
      prisma.appointmentService.count({ where: { active: true } }),
      prisma.appointment.count(),
      prisma.appointment.count({ where: { status: "CONFIRMED" } }),
      prisma.appointment.count({ where: { status: "CANCELLED" } }),
      prisma.appointment.count({ where: { status: "COMPLETED" } }),
      prisma.appointment.count({ where: { status: "NO_SHOW" } }),
      prisma.appointmentRequest.count(),
      prisma.appointmentRequest.count({ where: { status: "PENDING" } }),
      prisma.appointmentEvent.count(),
      prisma.$queryRaw`
        SELECT COUNT(*)::int AS overlaps
        FROM "Appointment" a
        JOIN "Appointment" b
          ON a."doctorId" = b."doctorId"
         AND a."id" < b."id"
         AND a."status" <> 'CANCELLED'
         AND b."status" <> 'CANCELLED'
         AND tstzrange(a."blockedFrom", a."blockedUntil", '[)') &&
             tstzrange(b."blockedFrom", b."blockedUntil", '[)')
      `,
      prisma.$queryRaw`
        SELECT COUNT(*)::int AS missing
        FROM "Appointment" a
        LEFT JOIN "AppointmentEvent" e ON e."appointmentId" = a."id"
        WHERE e."id" IS NULL
      `,
    ]);

    const overlaps = overlapCountRows[0]?.overlaps ?? 0;
    const appointmentsWithoutEvents = missingEventRows[0]?.missing ?? 0;

    const invariants = {
      singleOrZeroDoctor: doctorCount <= 1,
      validTimezones: timezoneInvalidCount === 0,
      catalogReadyWhenDoctorExists: doctorCount === 0 || servicesCount >= 1,
      zeroActiveOverlaps: overlaps === 0,
      everyAppointmentHasEvent: appointmentsWithoutEvents === 0,
    };

    const ok = Object.values(invariants).every(Boolean);

    console.log(
      JSON.stringify(
        {
          status: ok ? "ready" : "invalid",
          invariants,
          aggregates: {
            doctors: doctorCount,
            activeServices: servicesCount,
            appointmentsTotal,
            appointmentsConfirmed,
            appointmentsCancelled,
            appointmentsCompleted,
            appointmentsNoShow,
            requestsTotal,
            requestsPending,
            appointmentEvents: eventsCount,
          },
        },
        null,
        2
      )
    );

    process.exit(ok ? 0 : 1);
  } catch {
    console.log(JSON.stringify({ status: "error" }));
    process.exit(1);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

main();
