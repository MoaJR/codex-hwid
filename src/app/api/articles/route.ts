import { NextResponse } from "next/server";
import { listPublicArticles } from "@/modules/content/repository";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = (searchParams.get("q") ?? "").slice(0, 120);
  const categoria = (searchParams.get("categoria") ?? "").slice(0, 80);

  const items = await listPublicArticles({
    query: q || null,
    category: categoria || null,
  });

  return NextResponse.json(
    {
      items,
      total: items.length,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
