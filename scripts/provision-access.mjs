import readline from "node:readline";
import { PrismaClient } from "@prisma/client";
import { hashPassword } from "better-auth/crypto";
import { assertLocalDatabaseUrl, loadLocalEnvFile } from "./lib/env-loader.mjs";
import { ROLES } from "../src/modules/access/policy.mjs";

loadLocalEnvFile();

const ALLOWED_ROLES = new Set(Object.values(ROLES));

export function parseProvisionArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (
      token === "--password" ||
      token.startsWith("--password=") ||
      token === "-p"
    ) {
      throw new Error("PASSWORD_ARG_FORBIDDEN");
    }

    if (token.startsWith("--")) {
      const key = token.slice(2);
      if (!["email", "name", "role", "add-role", "confirm"].includes(key)) {
        throw new Error(`UNKNOWN_ARG:${key}`);
      }
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(`MISSING_VALUE:${key}`);
      }
      args[key] = next;
      i += 1;
    }
  }

  if (args.confirm !== "PROVISIONAR") {
    throw new Error("CONFIRMATION_REQUIRED");
  }

  if (!args.email || !args.email.includes("@")) {
    throw new Error("INVALID_EMAIL");
  }

  const normalizedEmail = args.email.trim().toLowerCase();

  if (args["add-role"]) {
    if (args.role || args.name) {
      throw new Error("ADD_ROLE_INCOMPATIBLE_WITH_CREATE_FLAGS");
    }
    const addRole = args["add-role"].trim().toUpperCase();
    if (!ALLOWED_ROLES.has(addRole)) {
      throw new Error("INVALID_ROLE");
    }
    return {
      mode: "add-role",
      email: normalizedEmail,
      role: addRole,
    };
  }

  if (!args.role || !args.name || args.name.trim().length < 2) {
    throw new Error("NAME_AND_ROLE_REQUIRED");
  }

  const createRole = args.role.trim().toUpperCase();
  if (!ALLOWED_ROLES.has(createRole)) {
    throw new Error("INVALID_ROLE");
  }

  return {
    mode: "create",
    email: normalizedEmail,
    name: args.name.trim(),
    role: createRole,
  };
}

function readHiddenLine(promptText) {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      // Non-TTY stdin pipe support (e.g. local automated fixture via stdin, never CLI args)
      let buffer = "";
      process.stdin.setEncoding("utf8");
      const onData = (chunk) => {
        buffer += chunk;
      };
      const onEnd = () => {
        const lines = buffer.split(/\r?\n/).filter((l) => l.length > 0);
        resolve(lines);
      };
      process.stdin.on("data", onData);
      process.stdin.once("end", onEnd);
      process.stdin.once("error", reject);
      return;
    }

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const origWrite = rl._writeToOutput;
    rl._writeToOutput = function writeMuted(str) {
      if (str.includes("\n") || str.includes("\r") || str === promptText) {
        origWrite.call(rl, str);
      }
    };

    rl.question(promptText, (answer) => {
      rl.close();
      process.stdout.write("\n");
      resolve(answer);
    });
  });
}

async function promptPasswordTwice() {
  if (!process.stdin.isTTY) {
    const lines = await readHiddenLine("");
    const [first, second] = Array.isArray(lines) ? lines : ["", ""];
    if (!first || first.length < 12 || first.length > 128) {
      throw new Error("PASSWORD_LENGTH_INVALID");
    }
    if (first !== second) {
      throw new Error("PASSWORD_MISMATCH");
    }
    return first;
  }

  const first = await readHiddenLine("Nova senha (mínimo 12 caracteres, sem eco): ");
  const second = await readHiddenLine("Confirme a nova senha: ");
  if (typeof first !== "string" || first.length < 12 || first.length > 128) {
    throw new Error("PASSWORD_LENGTH_INVALID");
  }
  if (first !== second) {
    throw new Error("PASSWORD_MISMATCH");
  }
  return first;
}

async function main() {
  let parsed;
  try {
    parsed = parseProvisionArgs(process.argv.slice(2));
    if (process.env.VERCEL_ENV !== "production") {
      assertLocalDatabaseUrl();
    }
  } catch (err) {
    console.log(
      JSON.stringify({
        status: "refused",
        code: err.code ?? err.message ?? "INVALID_INPUT",
      })
    );
    process.exit(1);
  }

  const prisma = new PrismaClient({ log: [] });

  try {
    if (parsed.mode === "add-role") {
      const result = await prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { email: parsed.email },
          select: { id: true, name: true },
        });
        if (!user) {
          throw new Error("ACCOUNT_NOT_FOUND");
        }

        if (parsed.role === ROLES.DOCTOR) {
          const otherDoctor = await tx.doctor.findFirst({
            where: { userId: { not: user.id } },
            select: { id: true },
          });
          if (otherDoctor) {
            throw new Error("SINGLE_DOCTOR_INVARIANT");
          }
        }

        const existingRole = await tx.userRole.findUnique({
          where: {
            userId_role: {
              userId: user.id,
              role: parsed.role,
            },
          },
          select: { id: true },
        });

        let roleAdded = false;
        if (!existingRole) {
          await tx.userRole.create({
            data: {
              userId: user.id,
              role: parsed.role,
            },
          });
          roleAdded = true;
        }

        if (parsed.role === ROLES.DOCTOR) {
          await tx.doctor.upsert({
            where: { userId: user.id },
            update: {},
            create: {
              userId: user.id,
              displayName: user.name,
              timezone: "America/Sao_Paulo",
            },
          });
        } else if (parsed.role === ROLES.PATIENT) {
          await tx.patient.upsert({
            where: { userId: user.id },
            update: {},
            create: { userId: user.id },
          });
        }

        if (roleAdded) {
          await tx.auditEvent.create({
            data: {
              action: "ROLE_GRANTED",
              outcome: "ALLOWED",
              source: "TRUSTED_CLI",
              subjectUserId: user.id,
              resourceType: "UserRole",
            },
          });
        }

        const totalRoles = await tx.userRole.count({ where: { userId: user.id } });
        return { roleAdded, totalRoles };
      });

      console.log(
        JSON.stringify({
          status: "ok",
          mode: "add-role",
          roleAdded: result.roleAdded,
          totalRolesOnAccount: result.totalRoles,
        })
      );
      return;
    }

    // Create mode
    const existingUser = await prisma.user.findUnique({
      where: { email: parsed.email },
      select: { id: true },
    });
    if (existingUser) {
      throw new Error("ACCOUNT_ALREADY_EXISTS");
    }

    if (parsed.role === ROLES.DOCTOR) {
      const existingDoctor = await prisma.doctor.findFirst({ select: { id: true } });
      if (existingDoctor) {
        throw new Error("SINGLE_DOCTOR_INVARIANT");
      }
    }

    const plainPassword = await promptPasswordTwice();
    const passwordHash = await hashPassword(plainPassword);

    await prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          email: parsed.email,
          name: parsed.name,
          emailVerified: true,
        },
        select: { id: true },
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
          role: parsed.role,
        },
      });

      if (parsed.role === ROLES.DOCTOR) {
        await tx.doctor.create({
          data: {
            userId: created.id,
            displayName: parsed.name,
            timezone: "America/Sao_Paulo",
          },
        });
      } else if (parsed.role === ROLES.PATIENT) {
        await tx.patient.create({
          data: {
            userId: created.id,
          },
        });
      }

      // Ensure zero active bootstrap sessions exist
      await tx.session.deleteMany({ where: { userId: created.id } });

      await tx.auditEvent.create({
        data: {
          action: "USER_PROVISIONED",
          outcome: "ALLOWED",
          source: "TRUSTED_CLI",
          subjectUserId: created.id,
          resourceType: "User",
          resourceId: created.id,
        },
      });
    });

    console.log(
      JSON.stringify({
        status: "ok",
        mode: "create",
        roleProvisioned: parsed.role,
        bootstrapSessionsActive: 0,
      })
    );
  } catch (err) {
    console.log(
      JSON.stringify({
        status: "failed",
        code: err.message ?? "PROVISION_FAILED",
      })
    );
    process.exit(1);
  } finally {
    await prisma.$disconnect().catch(() => {});
  }
}

const isMain =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/").split("/").pop());

if (isMain) {
  main();
}
