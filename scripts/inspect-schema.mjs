import { PrismaClient } from "@prisma/client";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";

loadLocalEnvFile();

const EXPECTED_TABLES = [
  "User",
  "Session",
  "Account",
  "Verification",
  "RateLimit",
  "ApiRateLimit",
  "UserRole",
  "Doctor",
  "Patient",
  "CareAssignment",
  "AuditEvent",
  "Article",
  "ArticleBlock",
  "AppointmentService",
  "AvailabilityRule",
  "AvailabilityException",
  "Appointment",
  "AppointmentEvent",
  "AppointmentRequest",
  "ClinicSettings",
  "PrivateDocument",
  "PatientClinicalSummary",
  "ClinicalEncounter",
  "ClinicalEncounterAddendum",
  "PatientSupportContact",
  "IssuedClinicalDocument",
];

const EXPECTED_ENUMS = [
  "Role",
  "AuditOutcome",
  "ArticleStatus",
  "ArticleBlockType",
  "AppointmentModality",
  "AvailabilityExceptionKind",
  "AppointmentStatus",
  "AppointmentEventKind",
  "AppointmentRequestStatus",
  "ProfessionalTitleMode",
  "PrivateDocumentKind",
  "ClinicalEncounterStatus",
  "IssuedClinicalDocumentType",
];

const EXPECTED_CHECKS = [
  "Article_slug_format_chk",
  "Article_readingMinutes_positive_chk",
  "Article_version_positive_chk",
  "Article_publishedAt_required_chk",
  "ArticleBlock_position_nonneg_chk",
  "ArticleBlock_text_nonempty_chk",
  "AppointmentService_duration_chk",
  "AvailabilityRule_bounds_chk",
  "AvailabilityException_interval_chk",
  "Appointment_interval_bounds_chk",
  "AppointmentRequest_interval_bounds_chk",
  "ClinicSettings_singleton_chk",
  "ClinicSettings_version_positive_chk",
  "PrivateDocument_size_positive_chk",
  "PrivateDocument_mime_allowed_chk",
  "PrivateDocument_sha256_format_chk",
  "PatientClinicalSummary_version_positive_chk",
  "ClinicalEncounter_version_positive_chk",
  "ClinicalEncounter_sha256_format_chk",
  "ClinicalEncounter_finalized_integrity_chk",
  "ClinicalEncounterAddendum_sha256_format_chk",
  "ClinicalEncounterAddendum_key_version_positive_chk",
  "PatientSupportContact_version_positive_chk",
  "PatientSupportContact_key_version_positive_chk",
  "PatientSupportContact_consent_version_chk",
  "PatientSupportContact_revoked_integrity_chk",
  "IssuedClinicalDocument_sha256_format_chk",
  "IssuedClinicalDocument_key_version_positive_chk",
];

const EXPECTED_EXCLUSIONS = [
  "Appointment_doctor_no_overlap_excl",
  "Appointment_patient_no_overlap_excl",
];

const EXPECTED_PARTIAL_INDEXES = [
  "AppointmentRequest_one_pending_per_patient_idx",
  "AppointmentRequest_one_pending_per_doctor_slot_idx",
];

async function main() {
  if (process.env.VERCEL_ENV !== "production") {
    assertLocalDatabaseUrl();
  }

  const prisma = new PrismaClient({ log: [] });
  try {
    const tables = await prisma.$queryRaw`
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public' AND table_type = 'BASE TABLE'
    `;
    const tableSet = new Set(tables.map((t) => t.table_name));
    const missingTables = EXPECTED_TABLES.filter((t) => !tableSet.has(t));

    const enums = await prisma.$queryRaw`
      SELECT t.typname
      FROM pg_type t
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public' AND t.typtype = 'e'
    `;
    const enumSet = new Set(enums.map((e) => e.typname));
    const missingEnums = EXPECTED_ENUMS.filter((e) => !enumSet.has(e));

    const checks = await prisma.$queryRaw`
      SELECT conname
      FROM pg_constraint
      WHERE contype = 'c'
    `;
    const checkSet = new Set(checks.map((c) => c.conname));
    const missingChecks = EXPECTED_CHECKS.filter((c) => !checkSet.has(c));

    const exclusions = await prisma.$queryRaw`
      SELECT conname
      FROM pg_constraint
      WHERE contype = 'x'
    `;
    const exclusionSet = new Set(exclusions.map((e) => e.conname));
    const missingExclusions = EXPECTED_EXCLUSIONS.filter((e) => !exclusionSet.has(e));

    const indexes = await prisma.$queryRaw`
      SELECT indexname
      FROM pg_indexes
      WHERE schemaname = 'public'
    `;
    const indexSet = new Set(indexes.map((i) => i.indexname));
    const missingPartialIndexes = EXPECTED_PARTIAL_INDEXES.filter(
      (idx) => !indexSet.has(idx)
    );

    const enumLabels = await prisma.$queryRaw`
      SELECT t.typname AS enum_name, e.enumlabel AS enum_label
      FROM pg_enum e
      JOIN pg_type t ON t.oid = e.enumtypid
      JOIN pg_namespace n ON n.oid = t.typnamespace
      WHERE n.nspname = 'public'
        AND t.typname IN ('AppointmentStatus', 'AppointmentEventKind', 'ProfessionalTitleMode')
    `;
    const labelsByEnum = new Map();
    for (const row of enumLabels) {
      if (!labelsByEnum.has(row.enum_name)) {
        labelsByEnum.set(row.enum_name, new Set());
      }
      labelsByEnum.get(row.enum_name).add(row.enum_label);
    }

    const expectedEnumValues = {
      AppointmentStatus: ["CONFIRMED", "CANCELLED", "COMPLETED", "NO_SHOW"],
      AppointmentEventKind: ["CREATED", "RESCHEDULED", "CANCELLED", "COMPLETED", "NO_SHOW"],
      ProfessionalTitleMode: ["PSYCHIATRIST", "POSTGRAD_PSYCHIATRY"],
    };
    const missingEnumValues = [];
    for (const [enumName, requiredLabels] of Object.entries(expectedEnumValues)) {
      const present = labelsByEnum.get(enumName) ?? new Set();
      for (const label of requiredLabels) {
        if (!present.has(label)) {
          missingEnumValues.push(`${enumName}.${label}`);
        }
      }
    }

    const ok =
      missingTables.length === 0 &&
      missingEnums.length === 0 &&
      missingEnumValues.length === 0 &&
      missingChecks.length === 0 &&
      missingExclusions.length === 0 &&
      missingPartialIndexes.length === 0;

    console.log(
      JSON.stringify(
        {
          status: ok ? "ready" : "invalid",
          expectedTables: EXPECTED_TABLES.length,
          presentTables: EXPECTED_TABLES.length - missingTables.length,
          missingTables,
          missingEnums,
          missingEnumValues,
          missingChecks,
          missingExclusions,
          missingPartialIndexes,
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
