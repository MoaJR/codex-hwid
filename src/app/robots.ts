import type { MetadataRoute } from "next";
import {
  ROBOTS_DISALLOW_PATHS,
  resolvePublicSiteOrigin,
} from "@/modules/site/public-discovery.mjs";

export const dynamic = "force-dynamic";

export default function robots(): MetadataRoute.Robots {
  const origin = resolvePublicSiteOrigin(process.env);

  const rules: MetadataRoute.Robots["rules"] = {
    userAgent: "*",
    allow: "/",
    disallow: [...ROBOTS_DISALLOW_PATHS],
  };

  return {
    rules,
    ...(origin ? { host: origin, sitemap: `${origin}/sitemap.xml` } : {}),
  };
}
