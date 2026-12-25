import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/seo-site";

export const dynamic = "force-dynamic";

/** robots.txt: everything public is open; the panel, sign-in and search results are not. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const origin = await siteOrigin();
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [...["/predict/login/", "/predict/me/", "/search/"].flatMap((p) => [`/en${p}`, `/ar${p}`]), "/admin/", "/uploads/fan-pending/", "/predict/login/", "/predict/me/", "/search/", "/go/", "/story/", "/*?*replytocom="],
      },
    ],
    sitemap: [`${origin}/sitemap.xml`, `${origin}/news-sitemap.xml`],
    host: origin,
  };
}
