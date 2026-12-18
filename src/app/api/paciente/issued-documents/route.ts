import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { listOwnIssuedDocuments } from "@/modules/clinical/issued-documents-store";

export const dynamic = "force-dynamic";

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

/**
 * Lista apenas os metadados dos documentos emitidos pelo consultório para o próprio
 * paciente (Fase 6B). Titularidade derivada da sessão; nenhum conteúdo clínico aqui.
 */
export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const res = await listOwnIssuedDocuments(actor);
    if (!res.ok) {
      return NextResponse.json(
        { error: "FORBIDDEN", message: "Acesso restrito ao titular dos documentos." },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }
    return NextResponse.json(
      { items: res.items },
      { status: 200, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível listar os documentos emitidos." },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
