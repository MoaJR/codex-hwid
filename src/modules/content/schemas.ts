import { z } from "zod";
import { isValidArticleSlug } from "@/modules/content/workflow.mjs";

export const EditorialBlockInputSchema = z
  .object({
    kind: z.enum(["PARAGRAPH", "HEADING", "LIST_ITEM", "CALLOUT"]),
    text: z
      .string()
      .transform((v) => v.trim())
      .refine((v) => v.length >= 1 && v.length <= 4000, {
        message: "Cada bloco deve conter entre 1 e 4000 caracteres.",
      }),
  })
  .strict();

const BaseDraftFields = {
  title: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 4 && v.length <= 160, {
      message: "O título deve ter entre 4 e 160 caracteres.",
    }),
  slug: z
    .string()
    .transform((v) => v.trim().toLowerCase())
    .refine((v) => isValidArticleSlug(v), {
      message:
        "O slug deve ter entre 3 e 120 caracteres usando apenas letras minúsculas, números e hífens.",
    }),
  summary: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 12 && v.length <= 420, {
      message: "O resumo deve ter entre 12 e 420 caracteres.",
    }),
  category: z
    .string()
    .transform((v) => v.trim())
    .refine((v) => v.length >= 2 && v.length <= 60, {
      message: "Informe uma categoria entre 2 e 60 caracteres.",
    }),
  readingMinutes: z
    .number()
    .int()
    .min(1, "O tempo de leitura mínimo é 1 minuto.")
    .max(180, "O tempo de leitura máximo é 180 minutos."),
  blocks: z
    .array(EditorialBlockInputSchema)
    .min(1, "Adicione pelo menos um bloco de conteúdo.")
    .max(40, "O artigo suporta no máximo 40 blocos estruturados."),
};

export const CreateArticleDraftSchema = z.object(BaseDraftFields).strict();

export const UpdateArticleDraftSchema = z
  .object({
    ...BaseDraftFields,
    version: z.number().int().min(1, "Versão inválida."),
  })
  .strict();

export const TransitionArticleSchema = z
  .object({
    action: z.enum(["SUBMIT_REVIEW", "PUBLISH", "RETURN_TO_DRAFT", "ARCHIVE"]),
    version: z.number().int().min(1, "Versão inválida."),
  })
  .strict();
