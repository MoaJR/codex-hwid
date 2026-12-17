-- CreateEnum
CREATE TYPE "ProfessionalTitleMode" AS ENUM ('PSYCHIATRIST', 'POSTGRAD_PSYCHIATRY');

-- CreateTable
CREATE TABLE "ClinicSettings" (
    "id" TEXT NOT NULL,
    "singletonKey" TEXT NOT NULL DEFAULT 'default',
    "professionalTitleMode" "ProfessionalTitleMode" NOT NULL DEFAULT 'PSYCHIATRIST',
    "crm" TEXT,
    "rqe" TEXT,
    "biography" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "clinicAddress" TEXT,
    "serviceHours" TEXT,
    "lgpdContactEmail" TEXT,
    "lgpdControllerName" TEXT,
    "version" INTEGER NOT NULL DEFAULT 1,
    "updatedByUserId" TEXT,
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ClinicSettings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ClinicSettings_singleton_chk" CHECK ("singletonKey" = 'default'),
    CONSTRAINT "ClinicSettings_version_positive_chk" CHECK ("version" >= 1)
);

-- CreateIndex
CREATE UNIQUE INDEX "ClinicSettings_singletonKey_key" ON "ClinicSettings"("singletonKey");

-- AddForeignKey
ALTER TABLE "ClinicSettings" ADD CONSTRAINT "ClinicSettings_updatedByUserId_fkey" FOREIGN KEY ("updatedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
