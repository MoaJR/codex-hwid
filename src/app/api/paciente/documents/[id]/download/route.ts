import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { openOwnPatientDocument } from "@/modules/clinical/documents-store";

export const dynamic = "force-dynamic";

/**
 * Entrega autenticada de documento privado do próprio paciente (Fase 6C).
 * Nunca devolve URL pública: o arquivo é transmitido pelo servidor, como anexo,
 * com `nosniff` e sem cache compartilhado.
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

  const { id } = await context.params;

  try {
    const res = await openOwnPatientDocument(actor, id);

    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          { error: "FORBIDDEN", message: "Acesso restrito ao titular dos documentos." },
          { status: 403 }
        );
      }
      if (res.code === "NOT_FOUND") {
        return NextResponse.json(
          { error: "NOT_FOUND", message: "Documento não encontrado." },
          { status: 404 }
        );
      }
      return NextResponse.json(
        {
          error: "STORAGE_UNAVAILABLE",
          message: "Armazenamento privado indisponível no momento. Tente novamente depois.",
        },
        { status: 503 }
      );
    }

    return new Response(res.stream, {
      status: 200,
      headers: {
        "Content-Type": res.document.mimeType,
        "Content-Disposition": `attachment; filename="documento-${res.document.id}.${res.document.extension}"`,
        "Content-Length": String(res.document.sizeBytes),
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível baixar o documento." },
      { status: 500 }
    );
  }
}
