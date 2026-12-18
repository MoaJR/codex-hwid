import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import { consumeApiRateLimit } from "@/server/http/request-guards";
import { canAccess, PERMISSIONS, ROLES } from "@/modules/access/policy.mjs";
import { getPatientDetail } from "@/modules/patients/patient-directory-store";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" } as const;

/**
 * Ficha operacional de um paciente (Fase 7 — gestão de pacientes).
 *
 * - Equipe operacional apenas (DOCTOR no próprio perfil ou SECRETARY na clínica única);
 *   `ADMIN` isolado e `PATIENT` recebem `403`.
 * - Não retorna conteúdo clínico, prontuários, documentos, telefone ou dado de terceiros:
 *   apenas identificação mínima, agenda do médico da sessão e contadores operacionais.
 * - O `id` é validado como UUID; paciente fora do escopo responde `404` sem detalhe interno.
 */
export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  const isDoctor = actor.roles.includes(ROLES.DOCTOR);
  const allowed = isDoctor
    ? canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { doctorUserId: actor.userId })
    : canAccess(actor, PERMISSIONS.APPOINTMENT_WRITE, { clinicOperation: true });

  if (!allowed) {
    return NextResponse.json(
      { error: "FORBIDDEN", message: "Permissão de agenda clínica obrigatória." },
      { status: 403, headers: NO_STORE }
    );
  }

  const { id } = await context.params;

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "scheduling:patient-detail",
      actor.userId,
      120,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitas leituras em sequência. Aguarde um instante." },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds), ...NO_STORE },
        }
      );
    }

    const res = await getPatientDetail(actor, id);
    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Sem permissão para consultar pacientes." },
          { status: 403, headers: NO_STORE }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Paciente não encontrado." },
          { status: 404, headers: NO_STORE }
        );
      }
      return NextResponse.json(
        { error: "UNAVAILABLE", message: "Não foi possível carregar a ficha agora." },
        { status: 503, headers: NO_STORE }
      );
    }

    return NextResponse.json(
      { ok: true, detail: res.detail },
      { status: 200, headers: NO_STORE }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível carregar a ficha agora." },
      { status: 500, headers: NO_STORE }
    );
  }
}
