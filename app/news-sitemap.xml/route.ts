import { getNews } from "@/lib/content";
import { seoFor } from "@/lib/seo-auto";
import { getSettings } from "@/lib/settings";
import { absUrl, siteOrigin } from "@/lib/seo-site";

export const dynamic = "force-dynamic";

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Google News sitemap: news of the last 48 hours (at most 1000), as Google News asks. */
export async function GET() {
  const origin = await siteOrigin();
  const name = getSettings().title;
  const since = Date.now() - 48 * 3_600_000;
  const items = getNews()
    .filter((p) => Date.parse(p.date) >= since)
    .slice(0, 1000)
    .map(
      (p) => `<url><loc>${x(absUrl(origin, p.path))}</loc><news:news><news:publication><news:name>${x(name)}</news:name><news:language>fa</news:language></news:publication><news:publication_date>${new Date(p.date).toISOString()}</news:publication_date><news:title>${x(seoFor(p).title)}</news:title></news:news></url>`,
    )
    .join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9">${items}</urlset>`;
  return new Response(xml, { headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
