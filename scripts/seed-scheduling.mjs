import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

const BASELINE_SERVICES = [
  {
    code: "primeira-consulta-presencial",
    label: "Primeira consulta presencial",
    modality: "IN_PERSON",
    durationMinutes: 60,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 15,
  },
  {
    code: "primeira-consulta-online",
    label: "Primeira consulta online (telemedicina)",
    modality: "ONLINE",
    durationMinutes: 60,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 15,
  },
  {
    code: "seguimento-presencial",
    label: "Consulta de seguimento presencial",
    modality: "IN_PERSON",
    durationMinutes: 50,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 10,
  },
  {
    code: "seguimento-online",
    label: "Consulta de seguimento online (telemedicina)",
    modality: "ONLINE",
    durationMinutes: 50,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 10,
  },
];

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    assertLocalDatabaseUrl();
  }

  const prisma = new PrismaClient({ log: [] });
  try {
    const doctors = await prisma.doctor.findMany({
      select: { id: true },
      take: 2,
    });

    if (doctors.length === 0) {
      // Production build before first doctor provision skips cleanly without failing
      console.log(
        JSON.stringify({ status: "skipped_no_doctor", inserted: 0, skipped: 0 }, null, 2)
      );
      return;
    }

    if (doctors.length > 1) {
      console.log(JSON.stringify({ status: "invalid_multiple_doctors" }));
      process.exit(1);
    }

    const doctorId = doctors[0].id;
    let inserted = 0;
    let skipped = 0;

    for (const svc of BASELINE_SERVICES) {
      const existing = await prisma.appointmentService.findUnique({
        where: {
          doctorId_code: {
            doctorId,
            code: svc.code,
          },
        },
        select: { id: true },
      });

      if (existing) {
        skipped += 1;
        continue;
      }

      await prisma.appointmentService.create({
        data: {
          doctorId,
          code: svc.code,
          label: svc.label,
          modality: svc.modality,
          durationMinutes: svc.durationMinutes,
          slotStepMinutes: svc.slotStepMinutes,
          bufferBeforeMinutes: svc.bufferBeforeMinutes,
          bufferAfterMinutes: svc.bufferAfterMinutes,
          active: true,
        },
      });
      inserted += 1;
    }

    console.log(JSON.stringify({ status: "ok", inserted, skipped }, null, 2));
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

main();
