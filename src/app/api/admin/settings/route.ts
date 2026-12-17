import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  readBoundedJson,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import { isValidInstitutionalEmail } from "@/modules/settings/institutional.mjs";
import {
  getAdminInstitutionalSettings,
  updateInstitutionalSettings,
} from "@/modules/settings/settings-store";

export const dynamic = "force-dynamic";

const OptionalEmailField = (fieldLabel: string) =>
  z
    .string()
    .max(180, `${fieldLabel} deve ter no máximo 180 caracteres.`)
    .refine(
      (val) => val.trim().length === 0 || isValidInstitutionalEmail(val),
      `Informe um endereço válido em ${fieldLabel.toLowerCase()}.`
    )
    .optional()
    .nullable();

const UpdateInstitutionalSettingsSchema = z
  .object({
    professionalTitleMode: z.enum(["PSYCHIATRIST", "POSTGRAD_PSYCHIATRY"], {
      errorMap: () => ({ message: "Selecione uma titulação profissional válida." }),
    }),
    crm: z
      .string()
      .max(60, "O registro CRM deve ter no máximo 60 caracteres.")
      .optional()
      .nullable(),
    rqe: z
      .string()
      .max(60, "O registro RQE deve ter no máximo 60 caracteres.")
      .optional()
      .nullable(),
    biography: z
      .string()
      .max(2400, "A apresentação e formação deve ter no máximo 2400 caracteres.")
      .optional()
      .nullable(),
    contactEmail: OptionalEmailField("E-mail institucional de atendimento"),
    contactPhone: z
      .string()
      .max(60, "O telefone de atendimento deve ter no máximo 60 caracteres.")
      .optional()
      .nullable(),
    clinicAddress: z
      .string()
      .max(400, "O endereço do consultório deve ter no máximo 400 caracteres.")
      .optional()
      .nullable(),
    serviceHours: z
      .string()
      .max(300, "O horário de atendimento deve ter no máximo 300 caracteres.")
      .optional()
      .nullable(),
    lgpdContactEmail: OptionalEmailField("E-mail oficial do titular (LGPD)"),
    lgpdControllerName: z
      .string()
      .max(160, "A identificação do controlador deve ter no máximo 160 caracteres.")
      .optional()
      .nullable(),
    version: z
      .number({ invalid_type_error: "Versão do registro inválida." })
      .int()
      .min(0, "Versão do registro inválida."),
  })
  .strict();

export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão administrativa obrigatória." },
      { status: 403 }
    );
  }

  try {
    const settings = await getAdminInstitutionalSettings(actor);
    if (!settings) {
      return NextResponse.json(
        { error: "FORBIDDEN", message: "Permissão administrativa obrigatória." },
        { status: 403 }
      );
    }
    return NextResponse.json({ ok: true, settings }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "Não foi possível carregar as configurações institucionais.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) {
    return originCheck.response;
  }

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  if (!canAccess(actor, PERMISSIONS.SETTINGS_MANAGE)) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão administrativa obrigatória." },
      { status: 403 }
    );
  }

  const bodyCheck = await readBoundedJson(request, 8192);
  if (!bodyCheck.ok) {
    return bodyCheck.response;
  }

  const parsed = UpdateInstitutionalSettingsSchema.safeParse(bodyCheck.data);
  if (!parsed.success) {
    const firstIssue =
      parsed.error.issues[0]?.message ?? "Verifique os campos institucionais informados.";
    return NextResponse.json(
      { error: "VALIDATION_ERROR", message: firstIssue },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "admin:update-settings",
      actor.userId,
      20,
      15 * 60_000
    );

    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: "RATE_LIMITED",
          message: "Limite de alterações atingido. Aguarde alguns minutos.",
        },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        }
      );
    }

    const res = await updateInstitutionalSettings(actor, parsed.data);
    if (!res.ok) {
      if (res.code === "VERSION_CONFLICT") {
        return NextResponse.json(
          {
            error: "VERSION_CONFLICT",
            message:
              "As configurações foram atualizadas em outra aba. Recarregue a página antes de salvar novamente.",
          },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: "FORBIDDEN", message: "Operação não autorizada." },
        { status: 403 }
      );
    }

    revalidatePath("/", "layout");

    return NextResponse.json({ ok: true, settings: res.settings }, { status: 200 });
  } catch {
    return NextResponse.json(
      {
        error: "INTERNAL_ERROR",
        message: "Não foi possível salvar as configurações institucionais.",
      },
      { status: 500 }
    );
  }
}
