-- Fase 6C (fundação): cofre privado de documentos clínicos.
-- Migration estritamente aditiva: cria apenas o enum PrivateDocumentKind e a tabela PrivateDocument.
-- Não altera tabelas existentes, não remove dados e não cria constraint destrutiva.

-- CreateEnum
CREATE TYPE "PrivateDocumentKind" AS ENUM ('EXAM_UPLOAD', 'ISSUED_DOCUMENT');

-- CreateTable
CREATE TABLE "PrivateDocument" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "uploadedByUserId" TEXT NOT NULL,
    "kind" "PrivateDocumentKind" NOT NULL DEFAULT 'EXAM_UPLOAD',
    "storageProvider" TEXT NOT NULL,
    "storageKey" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PrivateDocument_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "PrivateDocument_size_positive_chk" CHECK ("sizeBytes" > 0),
    CONSTRAINT "PrivateDocument_mime_allowed_chk" CHECK ("mimeType" IN ('application/pdf', 'image/jpeg', 'image/png')),
    CONSTRAINT "PrivateDocument_sha256_format_chk" CHECK ("sha256" ~ '^[0-9a-f]{64}$')
);

-- CreateIndex
CREATE UNIQUE INDEX "PrivateDocument_storageKey_key" ON "PrivateDocument"("storageKey");
CREATE INDEX "PrivateDocument_patientId_createdAt_idx" ON "PrivateDocument"("patientId", "createdAt");
CREATE INDEX "PrivateDocument_uploadedByUserId_idx" ON "PrivateDocument"("uploadedByUserId");

-- AddForeignKey
ALTER TABLE "PrivateDocument" ADD CONSTRAINT "PrivateDocument_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "PrivateDocument" ADD CONSTRAINT "PrivateDocument_uploadedByUserId_fkey" FOREIGN KEY ("uploadedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
