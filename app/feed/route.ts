import { getNews } from "@/lib/content";
import { postImage } from "@/lib/images";
import { seoFor } from "@/lib/seo-auto";
import { getSettings } from "@/lib/settings";
import { absUrl, siteOrigin } from "@/lib/seo-site";

export const dynamic = "force-dynamic";

const x = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const mime = (u: string) => (/\.png($|\?)/i.test(u) ? "image/png" : /\.webp($|\?)/i.test(u) ? "image/webp" : /\.gif($|\?)/i.test(u) ? "image/gif" : "image/jpeg");

/** RSS 2.0 at /feed/ (the old WordPress feed address): the latest 30 news. */
export async function GET() {
  const origin = await siteOrigin();
  const s = getSettings();
  const news = getNews().slice(0, 30);
  const items = news
    .map((p) => {
      const url = absUrl(origin, p.path);
      const img = postImage(p);
      const { title, description } = seoFor(p);
      return `<item><title>${x(title)}</title><link>${x(url)}</link><guid isPermaLink="true">${x(url)}</guid><pubDate>${new Date(p.date).toUTCString()}</pubDate>${p.categories.map((c) => `<category>${x(c)}</category>`).join("")}<description>${x(description)}</description>${img ? `<enclosure url="${x(absUrl(origin, img))}" type="${mime(img)}" length="0"/>` : ""}</item>`;
    })
    .join("");
  const rss = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${x(s.title)}</title><link>${origin}/</link><atom:link href="${origin}/feed/" rel="self" type="application/rss+xml"/><description>${x(s.description || s.title)}</description><language>fa-IR</language>${news[0] ? `<lastBuildDate>${new Date(news[0].modified ?? news[0].date).toUTCString()}</lastBuildDate>` : ""}${items}</channel></rss>`;
  return new Response(rss, { headers: { "Content-Type": "application/rss+xml; charset=utf-8", "Cache-Control": "public, max-age=300" } });
}
