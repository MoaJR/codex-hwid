-- Fase 6B: documento clínico emitido para impressão (sem assinatura eletrônica).
-- Migration estritamente aditiva: um enum novo e uma tabela nova, sem alterar
-- tabelas existentes, sem remover dados e sem constraint destrutiva.
-- O conteúdo do documento vive apenas como envelope AES-256-GCM.

-- CreateEnum
CREATE TYPE "IssuedClinicalDocumentType" AS ENUM ('SIMPLE_PRESCRIPTION', 'MEDICAL_CERTIFICATE', 'EXAM_REQUEST', 'CLINICAL_REPORT');

-- CreateTable
CREATE TABLE "IssuedClinicalDocument" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "doctorId" TEXT NOT NULL,
    "appointmentId" TEXT,
    "type" "IssuedClinicalDocumentType" NOT NULL,
    "contentCiphertext" TEXT NOT NULL,
    "contentIv" TEXT NOT NULL,
    "contentAuthTag" TEXT NOT NULL,
    "contentKeyVersion" INTEGER NOT NULL,
    "contentSha256" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "IssuedClinicalDocument_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "IssuedClinicalDocument_sha256_format_chk" CHECK ("contentSha256" ~ '^[0-9a-f]{64}$'),
    CONSTRAINT "IssuedClinicalDocument_key_version_positive_chk" CHECK ("contentKeyVersion" >= 1)
);

-- CreateIndex
CREATE INDEX "IssuedClinicalDocument_patientId_createdAt_idx" ON "IssuedClinicalDocument"("patientId", "createdAt");
CREATE INDEX "IssuedClinicalDocument_doctorId_createdAt_idx" ON "IssuedClinicalDocument"("doctorId", "createdAt");
CREATE INDEX "IssuedClinicalDocument_appointmentId_idx" ON "IssuedClinicalDocument"("appointmentId");

-- AddForeignKey
ALTER TABLE "IssuedClinicalDocument" ADD CONSTRAINT "IssuedClinicalDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IssuedClinicalDocument" ADD CONSTRAINT "IssuedClinicalDocument_doctorId_fkey" FOREIGN KEY ("doctorId") REFERENCES "Doctor"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "IssuedClinicalDocument" ADD CONSTRAINT "IssuedClinicalDocument_appointmentId_fkey" FOREIGN KEY ("appointmentId") REFERENCES "Appointment"("id") ON DELETE SET NULL ON UPDATE CASCADE;
