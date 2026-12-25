// The site's languages. Persian keeps the old addresses; English and Arabic live under /en/ and
// /ar/ (proxy.ts serves them from the same pages and says which language was asked for).

export type Lang = "fa" | "en" | "ar";
export const LANGS: Lang[] = ["fa", "en", "ar"];
export const OTHER_LANGS = ["en", "ar"] as const;
export type OtherLang = (typeof OTHER_LANGS)[number];
export const LANG_HEADER = "x-site-lang";

export const LANG_INFO: Record<Lang, { name: string; short: string; dir: "rtl" | "ltr"; og: string; locale: string }> = {
  fa: { name: "فارسی", short: "فا", dir: "rtl", og: "fa_IR", locale: "fa-IR" },
  en: { name: "English", short: "EN", dir: "ltr", og: "en_US", locale: "en" },
  ar: { name: "العربية", short: "ع", dir: "rtl", og: "ar_AR", locale: "ar" },
};

export const isLang = (v: unknown): v is Lang => v === "fa" || v === "en" || v === "ar";

/** The page's address without its language: "/en/league/" → "/league/". */
export const stripLang = (path: string) => path.replace(/^\/(en|ar)(?=\/|$|\?|#)/, "") || "/";

// Files, the panel and downloads exist once, whatever the language.
const SHARED = /^\/(admin|panel|uploads|download|feed|icons|banners|teams|fonts|_next)(\/|$)|^\/story\/|\.[a-z0-9]{2,5}([?#]|$)/i;

/** The same address in another language; other sites, files and #anchors stay as they are. */
export function localPath(lang: Lang, href: string): string {
  if (!href.startsWith("/") || href.startsWith("//") || SHARED.test(href)) return href;
  const bare = stripLang(href);
  const path = bare.startsWith("/") ? bare : `/${bare}`;
  return lang === "fa" ? path : `/${lang}${path}`;
}

/** Links inside a post's HTML, pointed at the same language. */
export const localLinks = (lang: Lang, html: string) =>
  lang === "fa" ? html : html.replace(/(<a\b[^>]*\bhref=)(["'])(\/[^"']*)\2/gi, (_, a: string, q: string, u: string) => `${a}${q}${localPath(lang, u)}${q}`);
