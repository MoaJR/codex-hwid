import "server-only";
import { NextResponse } from "next/server";
import { getVerifiedActor, type VerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { consumeApiRateLimit } from "@/server/http/request-guards";
import { canAccess, PERMISSIONS } from "@/modules/access/policy.mjs";
import type { ClinicalEncounterResult } from "@/modules/clinical/encounters-store";
import type { ClinicalSummaryResult } from "@/modules/clinical/summary-store";
import type { ClinicalRecordExportResult } from "@/modules/clinical/record-export";
import type { IssuedDocumentResult } from "@/modules/clinical/issued-documents-store";

/**
 * Respostas e guardas compartilhadas pelas rotas HTTP do Prontuário Eletrônico (Fase 6A).
 *
 * - Toda resposta usa allowlist e `Cache-Control: no-store` (dado clínico nunca é cacheado).
 * - Erros de domínio são traduzidos para códigos estáveis, sem stack, SQL ou detalhe interno.
 * - Nenhuma mensagem inclui texto clínico.
 */

type ClinicalErrorCode = Extract<ClinicalEncounterResult<unknown>, { ok: false }>["code"];

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export function clinicalJson(body: unknown, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: NO_STORE_HEADERS });
}

/**
 * Resolve a sessão e exige `clinical.read` / `clinical.write` (exclusivo de `ROLES.DOCTOR`).
 * Nunca aceita identidade, papel ou titular enviados pelo cliente.
 */
export async function requireClinicalActor(
  request: Request,
  level: "read" | "write"
): Promise<{ ok: true; actor: VerifiedActor } | { ok: false; response: NextResponse }> {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return {
      ok: false,
      response: clinicalJson(
        { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
        401
      ),
    };
  }

  const required = level === "write" ? PERMISSIONS.CLINICAL_WRITE : PERMISSIONS.CLINICAL_READ;
  if (!canAccess(actor, PERMISSIONS.CLINICAL_READ) || !canAccess(actor, required)) {
    return {
      ok: false,
      response: clinicalJson(
        { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
        403
      ),
    };
  }

  return { ok: true, actor };
}

/**
 * Limite compartilhado por escopo e ator (tabela `ApiRateLimit`).
 */
export async function enforceClinicalRateLimit(
  scope: string,
  actor: VerifiedActor,
  limit: number,
  windowMs = 60_000
): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  const rate = await consumeApiRateLimit(getPrisma(), scope, actor.userId, limit, windowMs);
  if (rate.allowed) return { ok: true };

  return {
    ok: false,
    response: NextResponse.json(
      { error: "RATE_LIMITED", message: "Muitas operações em sequência. Aguarde um instante." },
      {
        status: 429,
        headers: {
          ...NO_STORE_HEADERS,
          "Retry-After": String(rate.retryAfterSeconds),
        },
      }
    ),
  };
}

type ClinicalDocumentErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "STEP_UP_REQUIRED"
  | "STORAGE_UNAVAILABLE";

/**
 * Traduz erros do cofre clínico de documentos para respostas estáveis, sem detalhe interno.
 * O download de documento tem mensagem própria (`STEP_UP_REQUIRED` e `STORAGE_UNAVAILABLE`).
 */
export function clinicalDocumentErrorResponse(code: ClinicalDocumentErrorCode): NextResponse {
  switch (code) {
    case "FORBIDDEN":
      return clinicalJson(
        { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
        403
      );
    case "NOT_FOUND":
      return clinicalJson({ error: "NOT_FOUND", message: "Documento não encontrado." }, 404);
    case "STEP_UP_REQUIRED":
      return clinicalJson(
        {
          error: "STEP_UP_REQUIRED",
          message: "Confirme sua senha atual para acessar documentos clínicos.",
        },
        403
      );
    case "STORAGE_UNAVAILABLE":
      return clinicalJson(
        {
          error: "STORAGE_UNAVAILABLE",
          message: "Armazenamento privado indisponível no momento. Tente novamente depois.",
        },
        503
      );
    default:
      return clinicalJson(
        { error: "INTERNAL_ERROR", message: "Não foi possível concluir a operação." },
        500
      );
  }
}

type ClinicalSummaryErrorCode = Extract<ClinicalSummaryResult<unknown>, { ok: false }>["code"];

/**
 * Traduz erros do resumo clínico longitudinal do paciente (Fase 6A) para respostas
 * estáveis, sem stack, SQL ou detalhe interno.
 */
export function clinicalSummaryErrorResponse(code: ClinicalSummaryErrorCode): NextResponse {
  switch (code) {
    case "FORBIDDEN":
      return clinicalJson(
        { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
        403
      );
    case "NOT_FOUND":
    case "PATIENT_NOT_FOUND":
      return clinicalJson(
        { error: "PATIENT_NOT_FOUND", message: "Paciente não encontrado." },
        404
      );
    case "STEP_UP_REQUIRED":
      return clinicalJson(
        {
          error: "STEP_UP_REQUIRED",
          message: "Confirme sua senha atual para acessar o resumo clínico do paciente.",
        },
        403
      );
    case "ENCRYPTION_UNAVAILABLE":
      return clinicalJson(
        {
          error: "ENCRYPTION_UNAVAILABLE",
          message: "Resumo clínico indisponível neste ambiente no momento.",
        },
        503
      );
    case "VERSION_CONFLICT":
      return clinicalJson(
        {
          error: "VERSION_CONFLICT",
          message: "O resumo clínico foi atualizado em outra sessão. Recarregue antes de continuar.",
        },
        409
      );
    case "INTEGRITY_MISMATCH":
      return clinicalJson(
        {
          error: "INTEGRITY_MISMATCH",
          message:
            "Não foi possível confirmar a integridade do resumo clínico. Nenhum dado foi exibido.",
        },
        409
      );
    case "CONTENT_UNKNOWN_FIELD":
      return clinicalJson(
        { error: "CONTENT_UNKNOWN_FIELD", message: "O conteúdo enviado contém campo não permitido." },
        400
      );
    case "CONTENT_FIELD_INVALID":
      return clinicalJson(
        {
          error: "CONTENT_FIELD_INVALID",
          message: "Um dos campos excede o limite permitido ou tem formato inválido.",
        },
        400
      );
    case "CONTENT_EMPTY":
      return clinicalJson(
        {
          error: "CONTENT_EMPTY",
          message: "Preencha pelo menos um campo do resumo clínico antes de salvar.",
        },
        400
      );
    case "CONTENT_INVALID":
      return clinicalJson(
        { error: "CONTENT_INVALID", message: "Conteúdo do resumo clínico inválido." },
        400
      );
    default:
      return clinicalJson(
        { error: "INTERNAL_ERROR", message: "Não foi possível concluir a operação." },
        500
      );
  }
}

/**
 * Traduz códigos do domínio clínico para respostas HTTP estáveis e sem detalhes internos.
 */
export function clinicalErrorResponse(code: ClinicalErrorCode): NextResponse {
  switch (code) {
    case "FORBIDDEN":
      return clinicalJson(
        { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
        403
      );
    case "NOT_FOUND":
      return clinicalJson({ error: "NOT_FOUND", message: "Prontuário não encontrado." }, 404);
    case "PATIENT_NOT_FOUND":
      return clinicalJson({ error: "PATIENT_NOT_FOUND", message: "Paciente não encontrado." }, 404);
    case "STEP_UP_REQUIRED":
      return clinicalJson(
        {
          error: "STEP_UP_REQUIRED",
          message: "Confirme sua senha atual para acessar o prontuário.",
        },
        403
      );
    case "VERSION_CONFLICT":
      return clinicalJson(
        {
          error: "VERSION_CONFLICT",
          message: "Este prontuário foi atualizado em outra sessão. Recarregue antes de continuar.",
        },
        409
      );
    case "IMMUTABLE_ENCOUNTER":
      return clinicalJson(
        {
          error: "IMMUTABLE_ENCOUNTER",
          message: "Prontuário finalizado não pode ser alterado. Registre um adendo.",
        },
        409
      );
    case "NOT_FINALIZED":
      return clinicalJson(
        {
          error: "NOT_FINALIZED",
          message: "Adendos só podem ser registrados após a finalização do prontuário.",
        },
        409
      );
    case "ENCRYPTION_UNAVAILABLE":
      return clinicalJson(
        {
          error: "ENCRYPTION_UNAVAILABLE",
          message: "Prontuário indisponível neste ambiente no momento.",
        },
        503
      );
    case "INTEGRITY_MISMATCH":
      return clinicalJson(
        {
          error: "INTEGRITY_MISMATCH",
          message: "Não foi possível confirmar a integridade do prontuário. Nenhum dado foi exibido.",
        },
        409
      );
    case "CONTENT_UNKNOWN_FIELD":
      return clinicalJson(
        { error: "CONTENT_UNKNOWN_FIELD", message: "O conteúdo enviado contém campo não permitido." },
        400
      );
    case "CONTENT_FIELD_INVALID":
      return clinicalJson(
        {
          error: "CONTENT_FIELD_INVALID",
          message: "Um dos campos excede o limite permitido ou tem formato inválido.",
        },
        400
      );
    case "CONTENT_EMPTY":
      return clinicalJson(
        {
          error: "CONTENT_EMPTY",
          message: "Preencha pelo menos um bloco antes de salvar ou finalizar o prontuário.",
        },
        400
      );
    case "CONTENT_INVALID":
      return clinicalJson(
        { error: "CONTENT_INVALID", message: "Conteúdo do prontuário inválido." },
        400
      );
    case "ADDENDUM_INVALID":
      return clinicalJson(
        {
          error: "ADDENDUM_INVALID",
          message: "Informe o texto do adendo dentro do limite permitido.",
        },
        400
      );
    case "APPOINTMENT_NOT_FOUND":
      return clinicalJson(
        { error: "APPOINTMENT_NOT_FOUND", message: "Consulta não encontrada." },
        404
      );
    case "APPOINTMENT_CONFLICT":
      return clinicalJson(
        {
          error: "APPOINTMENT_CONFLICT",
          message:
            "Não foi possível vincular o prontuário a esta consulta agora. Recarregue e tente novamente.",
        },
        409
      );
    default:
      return clinicalJson(
        { error: "INTERNAL_ERROR", message: "Não foi possível concluir a operação." },
        500
      );
  }
}

type ClinicalExportErrorCode = Extract<ClinicalRecordExportResult<unknown>, { ok: false }>["code"];

/**
 * Traduz erros da cópia integral do prontuário (Fase 6A) para respostas estáveis,
 * sem stack, SQL, nome de tabela ou detalhe interno e sem texto clínico.
 */
export function clinicalExportErrorResponse(code: ClinicalExportErrorCode): NextResponse {
  switch (code) {
    case "FORBIDDEN":
      return clinicalJson(
        { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
        403
      );
    case "NOT_FOUND":
    case "PATIENT_NOT_FOUND":
      return clinicalJson(
        { error: "PATIENT_NOT_FOUND", message: "Paciente não encontrado." },
        404
      );
    case "STEP_UP_REQUIRED":
      return clinicalJson(
        {
          error: "STEP_UP_REQUIRED",
          message: "Confirme sua senha atual para gerar a cópia integral do prontuário.",
        },
        403
      );
    case "ENCRYPTION_UNAVAILABLE":
      return clinicalJson(
        {
          error: "ENCRYPTION_UNAVAILABLE",
          message: "Cópia integral indisponível neste ambiente no momento.",
        },
        503
      );
    case "INTEGRITY_MISMATCH":
      return clinicalJson(
        {
          error: "INTEGRITY_MISMATCH",
          message:
            "Não foi possível confirmar a integridade do prontuário. Nenhum dado foi gerado.",
        },
        409
      );
    default:
      return clinicalJson(
        { error: "INTERNAL_ERROR", message: "Não foi possível gerar a cópia integral agora." },
        500
      );
  }
}

type ClinicalIssuedDocumentErrorCode = Extract<IssuedDocumentResult<unknown>, { ok: false }>["code"];

/**
 * Traduz erros dos documentos clínicos emitidos para impressão (Fase 6B) em respostas
 * estáveis, sem stack, SQL, nome de tabela ou detalhe interno e sem texto clínico.
 */
export function clinicalIssuedDocumentErrorResponse(
  code: ClinicalIssuedDocumentErrorCode
): NextResponse {
  switch (code) {
    case "FORBIDDEN":
      return clinicalJson(
        { error: "FORBIDDEN", message: "Operação restrita ao médico responsável." },
        403
      );
    case "NOT_FOUND":
      return clinicalJson({ error: "NOT_FOUND", message: "Documento não encontrado." }, 404);
    case "PATIENT_NOT_FOUND":
      return clinicalJson({ error: "PATIENT_NOT_FOUND", message: "Paciente não encontrado." }, 404);
    case "APPOINTMENT_NOT_FOUND":
      return clinicalJson({ error: "APPOINTMENT_NOT_FOUND", message: "Consulta não encontrada." }, 404);
    case "STEP_UP_REQUIRED":
      return clinicalJson(
        {
          error: "STEP_UP_REQUIRED",
          message: "Confirme sua senha atual para emitir ou imprimir documentos clínicos.",
        },
        403
      );
    case "ENCRYPTION_UNAVAILABLE":
      return clinicalJson(
        {
          error: "ENCRYPTION_UNAVAILABLE",
          message: "Documentos emitidos indisponíveis neste ambiente no momento.",
        },
        503
      );
    case "INTEGRITY_MISMATCH":
      return clinicalJson(
        {
          error: "INTEGRITY_MISMATCH",
          message:
            "Não foi possível confirmar a integridade do documento. Nenhum dado foi exibido.",
        },
        409
      );
    case "TYPE_INVALID":
      return clinicalJson(
        { error: "TYPE_INVALID", message: "Tipo de documento inválido." },
        400
      );
    case "CONTENT_INVALID":
      return clinicalJson(
        { error: "CONTENT_INVALID", message: "Conteúdo do documento inválido." },
        400
      );
    case "CONTENT_UNKNOWN_FIELD":
      return clinicalJson(
        { error: "CONTENT_UNKNOWN_FIELD", message: "O conteúdo enviado contém campo não permitido." },
        400
      );
    case "CONTENT_FIELD_INVALID":
      return clinicalJson(
        {
          error: "CONTENT_FIELD_INVALID",
          message: "Um dos campos excede o limite permitido ou tem formato inválido.",
        },
        400
      );
    case "CONTENT_EMPTY":
      return clinicalJson(
        {
          error: "CONTENT_EMPTY",
          message: "Preencha os campos obrigatórios do documento antes de emitir.",
        },
        400
      );
    default:
      return clinicalJson(
        { error: "INTERNAL_ERROR", message: "Não foi possível concluir a operação." },
        500
      );
  }
}
