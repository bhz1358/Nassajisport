import { getProducts, shopOpen } from "@/lib/shop";
import { voiceOn } from "@/lib/voice";
import type { MetadataRoute } from "next";
import { getCategories, getPostsInCategory, getPublished } from "@/lib/content";
import { postImage } from "@/lib/images";
import { localPath, OTHER_LANGS, type OtherLang } from "@/lib/i18n/config";
import { getReports } from "@/lib/match-reports";
import { absUrl, siteOrigin } from "@/lib/seo-site";
import { getSquad } from "@/lib/squad";
import { storeModified } from "@/lib/store";
import { tagPages } from "@/lib/tags";
import { getPostTranslations } from "@/lib/translations";

export const dynamic = "force-dynamic";

/** sitemap.xml: every public page with its last change and pictures (for Google Images). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const origin = await siteOrigin();
  const u = (p: string) => absUrl(origin, p);
  const posts = getPublished();
  const newest = posts.reduce((m, p) => ((p.modified ?? p.date) > m ? (p.modified ?? p.date) : m), "1970-01-01");
  // The real time each page's data last changed (not "now": Google stops trusting lastmod that is always new).
  const changed = (store: string) => { const d = storeModified(store); return d ? { lastModified: d } : {}; };

  const fixed: MetadataRoute.Sitemap = [
    { url: u("/"), lastModified: newest, changeFrequency: "hourly", priority: 1 },
    { url: u("/league/"), ...changed("league"), changeFrequency: "daily", priority: 0.9 },
    { url: u("/team/"), ...changed("squad"), changeFrequency: "weekly", priority: 0.8 },
    { url: u("/match-reports/"), ...changed("match-reports"), changeFrequency: "weekly", priority: 0.7 },
    { url: u("/fans/"), changeFrequency: "daily", priority: 0.7 },
    { url: u("/predict/"), ...changed("predictions"), changeFrequency: "daily", priority: 0.7 },
    { url: u("/predict/table/"), ...changed("predictions"), changeFrequency: "daily", priority: 0.5 },
    { url: u("/ratings/"), ...changed("rating-votes"), changeFrequency: "weekly", priority: 0.6 },
    { url: u("/quiz/"), ...changed("quiz-answers"), changeFrequency: "daily", priority: 0.6 },
    { url: u("/penalty/"), changeFrequency: "weekly", priority: 0.5 },
    { url: u("/crossword/"), changeFrequency: "weekly", priority: 0.5 },
    ...(voiceOn() ? [{ url: u("/rooms/"), changeFrequency: "daily" as const, priority: 0.5 }] : []),
    ...(shopOpen() ? [u("/shop/"), ...getProducts().filter((p) => !p.hidden).map((p) => u(`/shop/${p.id}/`))].map((url) => ({ url, ...changed("shop-products"), changeFrequency: "daily" as const, priority: 0.7 })) : []),
    { url: u("/messages/"), ...changed("wall-messages"), changeFrequency: "daily", priority: 0.6 },
    { url: u("/fan-reporter/"), ...changed("fan-reports"), changeFrequency: "weekly", priority: 0.5 },
    { url: u("/contact/"), changeFrequency: "yearly", priority: 0.3 },
    { url: u("/app/"), changeFrequency: "monthly", priority: 0.5 },
  ];
  const categories: MetadataRoute.Sitemap = getCategories()
    .map((c) => ({ c, latest: getPostsInCategory(c.slug)[0] }))
    .filter((x) => x.latest)
    .map(({ c, latest }) => ({ url: u(`/category/${c.slug}/`), lastModified: latest.modified ?? latest.date, changeFrequency: "daily" as const, priority: 0.8 }));
  const articles: MetadataRoute.Sitemap = posts.map((p) => {
    const img = postImage(p);
    return {
      url: u(p.path),
      lastModified: p.modified ?? p.date,
      changeFrequency: p.type === "page" ? ("monthly" as const) : ("weekly" as const),
      priority: p.type === "page" ? 0.5 : 0.7,
      ...(img ? { images: [u(img)] } : {}),
    };
  });
  const squad = getSquad();
  const players: MetadataRoute.Sitemap = squad.players.map((p) => ({
    url: u(`/team/${p.slug}/`),
    changeFrequency: "weekly" as const,
    priority: 0.6,
    ...(p.photo ? { images: [u(p.photo)] } : {}),
  }));
  const reports: MetadataRoute.Sitemap = getReports().map((r) => ({ url: u(`/match-reports/${encodeURIComponent(r.id)}/`), changeFrequency: "monthly" as const, priority: 0.6 }));
  const tags: MetadataRoute.Sitemap = tagPages(3).map((t) => ({ url: u(`/tag/${t.slug}/`), lastModified: t.latest, changeFrequency: "weekly" as const, priority: 0.4 }));
  // The same pages in English and Arabic; news only where it has been translated.
  const done = getPostTranslations();
  const translated = (list: MetadataRoute.Sitemap) => OTHER_LANGS.flatMap((l) => list.map((e) => ({ ...e, url: inLang(l, e.url) })));
  const inLang = (l: OtherLang, url: string) => `${origin}${localPath(l, url.slice(origin.length))}`;
  const others: MetadataRoute.Sitemap = [
    ...translated([...fixed, ...players, ...reports]),
    ...OTHER_LANGS.flatMap((l) => [
      ...getCategories().filter((c) => getPostsInCategory(c.slug).some((p) => done[p.id]?.[l])).map((c) => ({ url: inLang(l, u(`/category/${c.slug}/`)), changeFrequency: "daily" as const, priority: 0.6 })),
      ...posts.flatMap((p) => {
        const t = done[p.id]?.[l];
        return t ? [{ url: inLang(l, u(p.path)), lastModified: t.at, changeFrequency: "weekly" as const, priority: 0.6 }] : [];
      }),
    ]),
  ];
  return [...fixed, ...categories, ...articles, ...players, ...reports, ...tags, ...others];
}
