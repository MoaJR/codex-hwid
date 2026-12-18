import { NextResponse } from "next/server";
import { getVerifiedActor } from "@/server/auth/session";
import { getPrisma } from "@/server/db/client";
import {
  consumeApiRateLimit,
  validateCanonicalOrigin,
} from "@/server/http/request-guards";
import { PRIVATE_DOCUMENT_MAX_BYTES } from "@/modules/clinical/document-files.mjs";
import {
  listOwnPatientDocuments,
  uploadOwnPatientDocument,
} from "@/modules/clinical/documents-store";

export const dynamic = "force-dynamic";

const MAX_MULTIPART_OVERHEAD_BYTES = 64 * 1024;

const NO_STORE_HEADERS = { "Cache-Control": "no-store" } as const;

export async function GET(request: Request) {
  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  try {
    const res = await listOwnPatientDocuments(actor);
    if (!res.ok) {
      return NextResponse.json(
        { error: "FORBIDDEN", message: "Acesso restrito ao titular dos documentos." },
        { status: 403 }
      );
    }
    return NextResponse.json({ items: res.items }, { status: 200, headers: NO_STORE_HEADERS });
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível listar os documentos." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const originCheck = validateCanonicalOrigin(request);
  if (!originCheck.ok) return originCheck.response;

  const actor = await getVerifiedActor(request.headers);
  if (!actor) {
    return NextResponse.json(
      { error: "UNAUTHENTICATED", message: "Sessão expirada ou ausente." },
      { status: 401 }
    );
  }

  const contentType = request.headers.get("content-type") ?? "";
  if (!contentType.toLowerCase().includes("multipart/form-data")) {
    return NextResponse.json(
      { error: "UNSUPPORTED_MEDIA_TYPE", message: "Envie o arquivo como multipart/form-data." },
      { status: 415 }
    );
  }

  const declaredLength = request.headers.get("content-length");
  if (
    declaredLength &&
    Number(declaredLength) > PRIVATE_DOCUMENT_MAX_BYTES + MAX_MULTIPART_OVERHEAD_BYTES
  ) {
    return NextResponse.json(
      { error: "PAYLOAD_TOO_LARGE", message: "Arquivo acima do limite permitido." },
      { status: 413 }
    );
  }

  try {
    const prisma = getPrisma();
    const rate = await consumeApiRateLimit(
      prisma,
      "patient:documents-upload",
      actor.userId,
      10,
      60_000
    );
    if (!rate.allowed) {
      return NextResponse.json(
        { error: "RATE_LIMITED", message: "Muitos envios em sequência. Aguarde um minuto." },
        { status: 429, headers: { "Retry-After": String(rate.retryAfterSeconds) } }
      );
    }

    let form: FormData;
    try {
      form = await request.formData();
    } catch {
      return NextResponse.json(
        { error: "INVALID_BODY", message: "Não foi possível ler o arquivo enviado." },
        { status: 400 }
      );
    }

    const file = form.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "FILE_REQUIRED", message: "Selecione um arquivo para enviar." },
        { status: 400 }
      );
    }

    if (file.size > PRIVATE_DOCUMENT_MAX_BYTES) {
      return NextResponse.json(
        { error: "PAYLOAD_TOO_LARGE", message: "Arquivo acima do limite permitido." },
        { status: 413 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    if (bytes.byteLength > PRIVATE_DOCUMENT_MAX_BYTES) {
      return NextResponse.json(
        { error: "PAYLOAD_TOO_LARGE", message: "Arquivo acima do limite permitido." },
        { status: 413 }
      );
    }

    const res = await uploadOwnPatientDocument(actor, {
      declaredMimeType: file.type,
      bytes,
    });

    if (!res.ok) {
      if (res.code === "FORBIDDEN") {
        return NextResponse.json(
          {
            error: "FORBIDDEN",
            message: "Apenas o próprio paciente pode enviar documentos.",
          },
          { status: 403 }
        );
      }
      if (res.code === "EMPTY_FILE") {
        return NextResponse.json(
          { error: "EMPTY_FILE", message: "O arquivo enviado está vazio." },
          { status: 400 }
        );
      }
      if (res.code === "FILE_TOO_LARGE") {
        return NextResponse.json(
          { error: "PAYLOAD_TOO_LARGE", message: "Arquivo acima do limite permitido." },
          { status: 413 }
        );
      }
      if (res.code === "UNSUPPORTED_MEDIA_TYPE" || res.code === "MIME_MISMATCH") {
        return NextResponse.json(
          {
            error: res.code,
            message: "Formato não aceito. Envie PDF, JPEG ou PNG.",
          },
          { status: 415 }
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

    return NextResponse.json(
      { ok: true, document: res.document },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch {
    return NextResponse.json(
      { error: "INTERNAL_ERROR", message: "Não foi possível enviar o documento." },
      { status: 500 }
    );
  }
}
