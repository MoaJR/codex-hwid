import { z } from "zod";

const IsoUtcTimestamp = z
  .string()
  .refine((val) => !Number.isNaN(new Date(val).getTime()), {
    message: "Data/horário inválido.",
  });

export const IdempotencyKeyHeaderSchema = z
  .string()
  .uuid("O cabeçalho Idempotency-Key deve ser um UUID válido.");

const WeeklyRuleObjectSchema = z
  .object({
    type: z.literal("RULE"),
    dayOfWeek: z.number().int().min(0).max(6),
    startMinute: z.number().int().min(0).max(1439),
    endMinute: z.number().int().min(1).max(1440),
  })
  .strict();

const ExceptionObjectSchema = z
  .object({
    type: z.literal("EXCEPTION"),
    kind: z.enum(["BLOCK", "EXTRA_OPENING"]),
    startsAt: IsoUtcTimestamp,
    endsAt: IsoUtcTimestamp,
  })
  .strict();

export const CreateAvailabilitySchema = z
  .discriminatedUnion("type", [WeeklyRuleObjectSchema, ExceptionObjectSchema])
  .superRefine((val, ctx) => {
    if (val.type === "RULE" && val.endMinute <= val.startMinute) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endMinute"],
        message: "O horário final da regra deve ser posterior ao horário inicial.",
      });
    }
    if (
      val.type === "EXCEPTION" &&
      new Date(val.endsAt).getTime() <= new Date(val.startsAt).getTime()
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "O término da exceção deve ser posterior ao início.",
      });
    }
  });

export const CreateStaffAppointmentSchema = z
  .object({
    patientId: z.string().min(1).max(64),
    serviceCode: z.string().min(2).max(80),
    startsAt: IsoUtcTimestamp,
  })
  .strict();

export const RescheduleAppointmentSchema = z
  .object({
    startsAt: IsoUtcTimestamp,
    version: z.number().int().min(1),
  })
  .strict();

export const EmptyMutationSchema = z.object({}).strict();

export const VersionedDecisionSchema = z
  .object({
    version: z.number().int().min(1),
  })
  .strict();

export const CreatePatientAppointmentRequestSchema = z
  .object({
    serviceCode: z.string().min(2).max(80),
    startsAt: IsoUtcTimestamp,
  })
  .strict();

export const AppointmentOutcomeSchema = z
  .object({
    status: z.enum(["COMPLETED", "NO_SHOW"]),
    version: z.number().int().min(1),
  })
  .strict();

const DateKeyPattern = /^\d{4}-\d{2}-\d{2}$/;

export const AgendaWindowQuerySchema = z
  .object({
    from: z
      .string()
      .regex(DateKeyPattern, "O parâmetro 'from' deve estar no formato YYYY-MM-DD.")
      .optional(),
    to: z
      .string()
      .regex(DateKeyPattern, "O parâmetro 'to' deve estar no formato YYYY-MM-DD.")
      .optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    if ((val.from && !val.to) || (!val.from && val.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["to"],
        message: "Informe os parâmetros 'from' e 'to' conjuntamente.",
      });
      return;
    }
    if (val.from && val.to) {
      const fromMs = Date.parse(`${val.from}T00:00:00Z`);
      const toMs = Date.parse(`${val.to}T00:00:00Z`);
      if (Number.isNaN(fromMs) || Number.isNaN(toMs) || toMs < fromMs) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["to"],
          message: "Intervalo de datas inválido.",
        });
        return;
      }
      const spanDays = Math.round((toMs - fromMs) / (24 * 60 * 60_000)) + 1;
      if (spanDays > 93) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["to"],
          message: "A janela consultada não pode exceder 93 dias.",
        });
      }
    }
  });

export const UpdateAvailabilityExceptionSchema = z
  .object({
    startsAt: IsoUtcTimestamp,
    endsAt: IsoUtcTimestamp,
    kind: z.enum(["BLOCK", "EXTRA_OPENING"]).optional(),
  })
  .strict()
  .superRefine((val, ctx) => {
    const startMs = new Date(val.startsAt).getTime();
    const endMs = new Date(val.endsAt).getTime();
    if (endMs <= startMs) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "O término da exceção deve ser posterior ao início.",
      });
    }
    if (endMs - startMs > 24 * 60 * 60_000) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endsAt"],
        message: "A exceção individual não pode exceder 24 horas.",
      });
    }
  });
