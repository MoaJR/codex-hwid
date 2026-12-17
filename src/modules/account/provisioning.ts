import "server-only";
import { hashPassword } from "better-auth/crypto";
import { getPrisma } from "@/server/db/client";
import { getAuthEnvironmentStatus } from "@/server/auth/config";
import { recordAuditEvent } from "@/server/audit/log";
import type { VerifiedActor } from "@/server/auth/session";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";
import {
  cleanEnvValue,
  getNormalizedAuthSecret,
} from "./auth-env.mjs";
import { verifySetupSecretConstantTime } from "./setup-secret.mjs";

export { verifySetupSecretConstantTime };

const BASELINE_CLINICAL_SERVICES = [
  {
    code: "primeira-consulta-presencial",
    label: "Primeira consulta presencial",
    modality: "IN_PERSON" as const,
    durationMinutes: 60,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 15,
  },
  {
    code: "primeira-consulta-online",
    label: "Primeira consulta online (telemedicina)",
    modality: "ONLINE" as const,
    durationMinutes: 60,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 15,
  },
  {
    code: "seguimento-presencial",
    label: "Consulta de seguimento presencial",
    modality: "IN_PERSON" as const,
    durationMinutes: 50,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 10,
  },
  {
    code: "seguimento-online",
    label: "Consulta de seguimento online (telemedicina)",
    modality: "ONLINE" as const,
    durationMinutes: 50,
    slotStepMinutes: 30,
    bufferBeforeMinutes: 0,
    bufferAfterMinutes: 10,
  },
];

function resolveExpectedSetupSecret(): {
  secret: string | null;
  usesDedicatedToken: boolean;
} {
  const dedicated = cleanEnvValue(process.env.INITIAL_SETUP_TOKEN);
  if (dedicated.length >= 16) {
    return { secret: dedicated, usesDedicatedToken: true };
  }

  const authEnv = getAuthEnvironmentStatus();
  const authSecret = getNormalizedAuthSecret(process.env);
  if (authEnv.secretValid && authSecret.length >= 32) {
    return { secret: authSecret, usesDedicatedToken: false };
  }

  return { secret: null, usesDedicatedToken: false };
}

export interface InitialSetupEnvChecks {
  enabledFlag: boolean;
  databaseConfigured: boolean;
  baseUrlValid: boolean;
  secretValid: boolean;
  databaseConnected: boolean;
}

export interface InitialSetupStatus {
  authReady: boolean;
  setupNeeded: boolean;
  secretConfigured: boolean;
  usesDedicatedToken: boolean;
  checks: InitialSetupEnvChecks;
}

export async function getInitialSetupStatus(): Promise<InitialSetupStatus> {
  const authEnv = getAuthEnvironmentStatus();
  const expected = resolveExpectedSetupSecret();

  if (!authEnv.ready) {
    return {
      authReady: false,
      setupNeeded: false,
      secretConfigured: Boolean(expected.secret),
      usesDedicatedToken: expected.usesDedicatedToken,
      checks: {
        enabledFlag: authEnv.enabledFlag,
        databaseConfigured: authEnv.databaseConfigured,
        baseUrlValid: authEnv.baseUrlValid,
        secretValid: authEnv.secretValid,
        databaseConnected: false,
      },
    };
  }

  try {
    const prisma = getPrisma();
    const [userCount, doctorCount] = await Promise.all([
      prisma.user.count(),
      prisma.doctor.count(),
    ]);

    return {
      authReady: true,
      setupNeeded: userCount === 0 && doctorCount === 0,
      secretConfigured: Boolean(expected.secret),
      usesDedicatedToken: expected.usesDedicatedToken,
      checks: {
        enabledFlag: authEnv.enabledFlag,
        databaseConfigured: authEnv.databaseConfigured,
        baseUrlValid: authEnv.baseUrlValid,
        secretValid: authEnv.secretValid,
        databaseConnected: true,
      },
    };
  } catch {
    return {
      authReady: false,
      setupNeeded: false,
      secretConfigured: Boolean(expected.secret),
      usesDedicatedToken: expected.usesDedicatedToken,
      checks: {
        enabledFlag: authEnv.enabledFlag,
        databaseConfigured: authEnv.databaseConfigured,
        baseUrlValid: authEnv.baseUrlValid,
        secretValid: authEnv.secretValid,
        databaseConnected: false,
      },
    };
  }
}

export async function bootstrapInitialOwnerAccount(input: {
  name: string;
  email: string;
  password: string;
  setupCode: string;
}): Promise<
  | { ok: true; servicesSeeded: number }
  | {
      ok: false;
      code:
        | "AUTH_NOT_READY"
        | "INVALID_SETUP_CODE"
        | "SETUP_ALREADY_COMPLETED";
    }
> {
  const authEnv = getAuthEnvironmentStatus();
  const expected = resolveExpectedSetupSecret();

  if (!authEnv.ready || !expected.secret) {
    return { ok: false, code: "AUTH_NOT_READY" };
  }

  const prisma = getPrisma();

  if (!verifySetupSecretConstantTime(input.setupCode, expected.secret)) {
    const [userCount, doctorCount] = await Promise.all([
      prisma.user.count(),
      prisma.doctor.count(),
    ]);
    if (userCount > 0 || doctorCount > 0) {
      return { ok: false, code: "SETUP_ALREADY_COMPLETED" };
    }
    await recordAuditEvent(prisma, {
      action: "OWNER_SETUP_DENIED",
      outcome: "DENIED",
      source: "INITIAL_SETUP",
      resourceType: "InitialSetup",
    });
    return { ok: false, code: "INVALID_SETUP_CODE" };
  }

  const normalizedEmail = input.email.trim().toLowerCase();
  const displayName = input.name.trim();
  const passwordHash = await hashPassword(input.password);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('initial_owner_bootstrap'))`;

    const [userCount, doctorCount] = await Promise.all([
      tx.user.count(),
      tx.doctor.count(),
    ]);

    if (userCount > 0 || doctorCount > 0) {
      return { ok: false as const, code: "SETUP_ALREADY_COMPLETED" as const };
    }

    const createdUser = await tx.user.create({
      data: {
        email: normalizedEmail,
        name: displayName,
        emailVerified: true,
      },
      select: { id: true },
    });

    await tx.account.create({
      data: {
        userId: createdUser.id,
        accountId: createdUser.id,
        providerId: "credential",
        password: passwordHash,
      },
    });

    await tx.userRole.createMany({
      data: [
        { userId: createdUser.id, role: "DOCTOR" },
        { userId: createdUser.id, role: "ADMIN" },
      ],
    });

    const createdDoctor = await tx.doctor.create({
      data: {
        userId: createdUser.id,
        displayName,
        timezone: "America/Sao_Paulo",
      },
      select: { id: true },
    });

    for (const svc of BASELINE_CLINICAL_SERVICES) {
      await tx.appointmentService.create({
        data: {
          doctorId: createdDoctor.id,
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
    }

    await tx.session.deleteMany({ where: { userId: createdUser.id } });

    await recordAuditEvent(tx, {
      action: "OWNER_WEB_BOOTSTRAPPED",
      outcome: "ALLOWED",
      source: "INITIAL_SETUP",
      actorUserId: createdUser.id,
      subjectUserId: createdUser.id,
      resourceType: "User",
      resourceId: createdUser.id,
    });

    return {
      ok: true as const,
      servicesSeeded: BASELINE_CLINICAL_SERVICES.length,
    };
  });
}

export interface SecretaryAccountDto {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/**
 * Lists operational SECRETARY accounts for /painel/administracao without ever touching
 * Patient, Doctor, CareAssignment, or Appointment models.
 */
export async function listSecretaryAccounts(): Promise<SecretaryAccountDto[]> {
  const prisma = getPrisma();
  const rows = await prisma.userRole.findMany({
    where: { role: "SECRETARY" },
    orderBy: { createdAt: "asc" },
    select: {
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
        },
      },
    },
  });

  return rows.map((row) => ({
    id: row.user.id,
    name: row.user.name,
    email: row.user.email,
    createdAt: row.createdAt.toISOString(),
  }));
}

export async function provisionSecretaryAccount(
  actor: VerifiedActor,
  input: { name: string; email: string; initialPassword: string }
): Promise<
  | { ok: true; secretary: SecretaryAccountDto }
  | { ok: false; code: "FORBIDDEN" | "EMAIL_ALREADY_EXISTS" }
> {
  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim();
  const passwordHash = await hashPassword(input.initialPassword);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${normalizedEmail}))`;

    const existing = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      return { ok: false as const, code: "EMAIL_ALREADY_EXISTS" as const };
    }

    const created = await tx.user.create({
      data: {
        email: normalizedEmail,
        name: cleanName,
        emailVerified: true,
      },
      select: { id: true, name: true, email: true, createdAt: true },
    });

    await tx.account.create({
      data: {
        userId: created.id,
        accountId: created.id,
        providerId: "credential",
        password: passwordHash,
      },
    });

    await tx.userRole.create({
      data: {
        userId: created.id,
        role: "SECRETARY",
      },
    });

    await recordAuditEvent(tx, {
      action: "SECRETARY_PROVISIONED",
      outcome: "ALLOWED",
      source: "ADMIN_PANEL",
      actorUserId: actor.userId,
      subjectUserId: created.id,
      resourceType: "User",
      resourceId: created.id,
    });

    return {
      ok: true as const,
      secretary: {
        id: created.id,
        name: created.name,
        email: created.email,
        createdAt: created.createdAt.toISOString(),
      },
    };
  });
}

export async function provisionPatientAccount(
  actor: VerifiedActor,
  input: { name: string; email: string; initialPassword: string }
): Promise<
  | { ok: true; patient: { id: string; name: string; email: string } }
  | { ok: false; code: "FORBIDDEN" | "EMAIL_ALREADY_EXISTS" }
> {
  const isDoctor = actor.roles.includes(ROLES.DOCTOR);
  const allowed = isDoctor
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  if (!allowed) {
    return { ok: false, code: "FORBIDDEN" };
  }

  const prisma = getPrisma();
  const normalizedEmail = input.email.trim().toLowerCase();
  const cleanName = input.name.trim();
  const passwordHash = await hashPassword(input.initialPassword);

  return prisma.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${normalizedEmail}))`;

    const existing = await tx.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    });
    if (existing) {
      return { ok: false as const, code: "EMAIL_ALREADY_EXISTS" as const };
    }

    const createdUser = await tx.user.create({
      data: {
        email: normalizedEmail,
        name: cleanName,
        emailVerified: true,
      },
      select: { id: true, name: true, email: true },
    });

    await tx.account.create({
      data: {
        userId: createdUser.id,
        accountId: createdUser.id,
        providerId: "credential",
        password: passwordHash,
      },
    });

    await tx.userRole.create({
      data: {
        userId: createdUser.id,
        role: "PATIENT",
      },
    });

    const createdPatient = await tx.patient.create({
      data: {
        userId: createdUser.id,
      },
      select: { id: true },
    });

    await recordAuditEvent(tx, {
      action: "PATIENT_PROVISIONED",
      outcome: "ALLOWED",
      source: "SCHEDULING_API",
      actorUserId: actor.userId,
      subjectUserId: createdUser.id,
      resourceType: "Patient",
      resourceId: createdPatient.id,
    });

    return {
      ok: true as const,
      patient: {
        id: createdPatient.id,
        name: createdUser.name,
        email: createdUser.email,
      },
    };
  });
}
