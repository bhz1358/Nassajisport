// Tag pages (/tag/<slug>/), as on the old WordPress site: a tag's slug is its name with spaces
// as hyphens (Persian letters kept), Latin letters in lower case.

import { getNews } from "./content";
import type { Post } from "./types";

export const tagSlug = (tag: string) =>
  tag
    .trim()
    .replace(/ي/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[\s‌]+/g, "-")
    .replace(/[?#/\\%]+/g, "")
    .toLowerCase();

/** Published news with this tag, newest first; the tag's display name. */
export function postsWithTag(slug: string): { name: string; posts: Post[] } | undefined {
  const want = tagSlug(decodeURIComponent(slug));
  let name: string | undefined;
  const posts = getNews().filter((p) =>
    p.tags.some((t) => {
      const hit = tagSlug(t) === want;
      if (hit && !name) name = t;
      return hit;
    }),
  );
  return name ? { name, posts } : undefined;
}

/** Tags used by at least `min` posts (for the sitemap and «related topics»). */
export function tagPages(min = 2): { name: string; slug: string; count: number; latest: string }[] {
  const map = new Map<string, { name: string; slug: string; count: number; latest: string }>();
  for (const p of getNews()) {
    for (const t of p.tags) {
      const slug = tagSlug(t);
      if (!slug) continue;
      const e = map.get(slug) ?? { name: t, slug, count: 0, latest: "1970-01-01" };
      e.count++;
      const d = p.modified ?? p.date;
      if (d > e.latest) e.latest = d;
      map.set(slug, e);
    }
  }
  return [...map.values()].filter((e) => e.count >= min).sort((a, b) => b.count - a.count);
}
