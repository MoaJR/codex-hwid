-- Fase 6A: Prontuário Eletrônico Psiquiátrico (PEP) + reforço de sessão do Gate G4-A.
-- Migration estritamente aditiva: novo enum, nova coluna opcional em Session e três tabelas novas.
-- Nenhuma tabela existente é alterada além de Session.clinicalStepUpAt (nullable).

-- CreateEnum
CREATE TYPE "ClinicalEncounterStatus" AS ENUM ('IN_PROGRESS', 'FINALIZED');

-- AlterTable (Gate G4-A: marcação de reautenticação recente por sessão)
ALTER TABLE "Session" ADD COLUMN "clinicalStepUpAt" TIMESTAMPTZ(6);

-- CreateTable
CREATE TABLE "PatientClinicalSummary" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "contentCiphertext" TEXT,
    "contentIv" TEXT,
    "contentAuthTag" TEXT,
    "contentKeyVersion" INTEGER,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PatientClinicalSummary_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PatientClinicalSummary_version_positive_chk" CHECK ("version" >= 1)
);

-- CreateTable
CREATE TABLE "ClinicalEncounter" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "status" "ClinicalEncounterStatus" NOT NULL DEFAULT 'IN_PROGRESS',
    "contentCiphertext" TEXT,
    "contentIv" TEXT,
    "contentAuthTag" TEXT,
    "contentKeyVersion" INTEGER,
    "contentSha256" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "finalizedAt" TIMESTAMPTZ(6),
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ClinicalEncounter_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClinicalEncounter_version_positive_chk" CHECK ("version" >= 1),
    CONSTRAINT "ClinicalEncounter_sha256_format_chk" CHECK ("contentSha256" IS NULL OR "contentSha256" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "ClinicalEncounter_finalized_integrity_chk" CHECK ("status" <> 'FINALIZED' OR ("finalizedAt" IS NOT NULL AND "contentSha256" IS NOT NULL))
);

-- CreateTable
CREATE TABLE "ClinicalEncounterAddendum" (
    "id" TEXT NOT NULL,
    "encounterId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "contentCiphertext" TEXT NOT NULL,
    "contentIv" TEXT NOT NULL,
    "contentAuthTag" TEXT NOT NULL,
    "contentKeyVersion" INTEGER NOT NULL,
    "contentSha256" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ClinicalEncounterAddendum_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClinicalEncounterAddendum_sha256_format_chk" CHECK ("contentSha256" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "ClinicalEncounterAddendum_key_version_positive_chk" CHECK ("contentKeyVersion" >= 1)
);

-- CreateIndex
CREATE UNIQUE INDEX "PatientClinicalSummary_patientId_key" ON "PatientClinicalSummary"("patientId");
CREATE UNIQUE INDEX "ClinicalEncounter_appointmentId_key" ON "ClinicalEncounter"("appointmentId");
CREATE INDEX "ClinicalEncounter_patientId_createdAt_idx" ON "ClinicalEncounter"("patientId", "createdAt");
CREATE INDEX "ClinicalEncounter_doctorId_createdAt_idx" ON "ClinicalEncounter"("doctorId", "createdAt");
CREATE INDEX "ClinicalEncounterAddendum_encounterId_createdAt_idx" ON "ClinicalEncounterAddendum"("encounterId", "createdAt");

-- AddForeignKey
ALTER TABLE "PatientClinicalSummary" ADD CONSTRAINT "PatientClinicalSummary_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientClinicalSummary" ADD CONSTRAINT "PatientClinicalSummary_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounter" ADD CONSTRAINT "ClinicalEncounter_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounterAddendum" ADD CONSTRAINT "ClinicalEncounterAddendum_encounterId_fkey" FOREIGN KEY ("encounterId") REFERENCES "ClinicalEncounter"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ClinicalEncounterAddendum" ADD CONSTRAINT "ClinicalEncounterAddendum_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
