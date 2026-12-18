import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { openOwnIssuedDocumentForDownload } from "@/modules/clinical/issued-documents-store";

export const dynamic = "force-dynamic";

/**
 * Entrega autenticada do documento emitido ao próprio paciente (Fase 6B).
 * O HTML imprimível vai como anexo (`Content-Disposition: attachment`), com `nosniff`
 * e sem cache compartilhado. Nunca existe URL pública; terceiros recebem `404`.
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
    const res = await openOwnIssuedDocumentForDownload(actor, id);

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
      if (res.code === "ENCRYPTION_UNAVAILABLE") {
        return NextResponse.json(
          {
            error: "ENCRYPTION_UNAVAILABLE",
            message: "Documentos emitidos indisponíveis neste ambiente no momento.",
          },
          { status: 503 }
        );
      }
      return NextResponse.json(
        {
          error: "INTEGRITY_MISMATCH",
          message: "Não foi possível confirmar a integridade do documento. Nenhum dado foi exibido.",
        },
        { status: 409 }
      );
    }

    return new NextResponse(res.data.html, {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Disposition": `attachment; filename="${res.data.filename}"`,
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
