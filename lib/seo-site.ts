// Site-wide SEO helpers: the public origin (for absolute URLs in sitemaps, feeds and structured
// data) and the organisation's identity for schema.org.

import { headers } from "next/headers";
import { LANG_INFO } from "./i18n/config";
import type { Tr } from "./i18n/server";
import { bannerUrl, getSettings, logoUrl } from "./settings";

/** https://nassajisport.com (SITE_URL), else the address the visitor used. No trailing slash. */
export async function siteOrigin(): Promise<string> {
  if (process.env.SITE_URL) return process.env.SITE_URL.replace(/\/$/, "");
  try {
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost";
    if (/^[a-z0-9.:-]+$/i.test(host)) return `${h.get("x-forwarded-proto") === "https" ? "https" : "http"}://${host}`;
  } catch {
    /* outside a request */
  }
  return "http://localhost";
}

/** An absolute URL for a site path or upload (already absolute URLs pass through). */
export const absUrl = (origin: string, path: string) => (/^https?:\/\//.test(path) ? path : `${origin}${path.startsWith("/") ? "" : "/"}${encodeURI(decodeURI(path))}`);

/** The publisher (schema.org NewsMediaOrganization) with its social profiles. */
export function organization(origin: string) {
  const s = getSettings();
  const sameAs = Object.values(s.social ?? {}).filter((u): u is string => typeof u === "string" && /^https?:\/\//.test(u));
  return {
    "@type": "NewsMediaOrganization",
    "@id": `${origin}/#organization`,
    name: s.title,
    url: `${origin}/`,
    logo: { "@type": "ImageObject", url: absUrl(origin, logoUrl(s)) },
    ...(sameAs.length ? { sameAs } : {}),
  };
}

/** JSON for a <script type="application/ld+json">, with "<" escaped so text can't close the tag. */
export const ldJson = (data: unknown) => JSON.stringify(data).replace(/</g, "\\u003c");

type Share = { tr: Tr; title: string; description?: string; url: string; image?: string; alt?: string; type?: "website" | "article" | "profile" };

/**
 * Open Graph and Twitter tags for a page: its own title, text and address, its picture or else the
 * site's banner. A page that sets openGraph replaces the layout's whole openGraph, so the site
 * name, locale and picture are repeated here.
 */
export function shareMeta({ tr, title, description, url, image, alt, type = "website" }: Share) {
  const s = getSettings();
  const img = image || bannerUrl(s) || logoUrl(s);
  return {
    openGraph: { type, siteName: tr.x(s.title), locale: LANG_INFO[tr.lang].og, title, url: tr.href(url), ...(description ? { description } : {}), images: [{ url: img, alt: alt ?? title }] },
    twitter: { card: "summary_large_image" as const, title, ...(description ? { description } : {}), images: [img] },
  };
}
