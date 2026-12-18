-- Fase 6A (pendência): contatos de apoio autorizados pelo paciente.
-- Migration estritamente aditiva: uma tabela nova, sem alterar tabelas existentes.
-- O conteúdo (nome, relação, telefone) vive apenas como envelope AES-256-GCM.

-- CreateTable
CREATE TABLE "PatientSupportContact" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "contentCiphertext" TEXT NOT NULL,
    "contentIv" TEXT NOT NULL,
    "contentAuthTag" TEXT NOT NULL,
    "contentKeyVersion" INTEGER NOT NULL,
    "consentVersion" TEXT NOT NULL,
    "consentGrantedAt" TIMESTAMPTZ(6) NOT NULL,
    "revokedAt" TIMESTAMPTZ(6),
    "version" INTEGER NOT NULL DEFAULT 1,
    "createdByUserId" TEXT NOT NULL,
    "revokedByUserId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "PatientSupportContact_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PatientSupportContact_version_positive_chk" CHECK ("version" >= 1),
    CONSTRAINT "PatientSupportContact_key_version_positive_chk" CHECK ("contentKeyVersion" >= 1),
    CONSTRAINT "PatientSupportContact_consent_version_chk" CHECK ("consentVersion" ~ '^[0-9]{1,3}$'),
    CONSTRAINT "PatientSupportContact_revoked_integrity_chk" CHECK ("revokedAt" IS NULL OR "revokedByUserId" IS NOT NULL)
);

-- CreateIndex
CREATE INDEX "PatientSupportContact_patientId_createdAt_idx" ON "PatientSupportContact"("patientId", "createdAt");
CREATE INDEX "PatientSupportContact_createdByUserId_idx" ON "PatientSupportContact"("createdByUserId");
CREATE INDEX "PatientSupportContact_revokedByUserId_idx" ON "PatientSupportContact"("revokedByUserId");

-- AddForeignKey
ALTER TABLE "PatientSupportContact" ADD CONSTRAINT "PatientSupportContact_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientSupportContact" ADD CONSTRAINT "PatientSupportContact_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PatientSupportContact" ADD CONSTRAINT "PatientSupportContact_revokedByUserId_fkey" FOREIGN KEY ("revokedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
