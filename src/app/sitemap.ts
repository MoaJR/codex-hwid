import type { MetadataRoute } from "next";
import { listPublicArticles } from "@/modules/content/repository";
import {
  buildPublicSitemapEntries,
  resolvePublicSiteOrigin,
} from "@/modules/site/public-discovery.mjs";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = resolvePublicSiteOrigin(process.env);
  if (!origin) return [];

  let articles: Array<{ slug: string; publishedAt: string }> = [];
  try {
    articles = await listPublicArticles();
  } catch {
    // Falha de banco nunca derruba o sitemap: publica apenas as rotas institucionais.
    articles = [];
  }

  return buildPublicSitemapEntries({ origin, articles });
}
