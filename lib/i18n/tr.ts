// tr("متن فارسی") → the text in the page's language. The Persian text is the key, so a text that
// has no translation yet simply shows in Persian. Used by both server and client components.

import { createElement, Fragment } from "react";
import { LANG_INFO, localPath, type Lang } from "./config.ts";

export type Messages = Record<string, string>;

const TZ = "Asia/Tehran";
const cache = new Map<string, Intl.DateTimeFormat>();
function fmt(lang: Lang, kind: "date" | "short" | "weekday" | "time") {
  const key = lang + kind;
  let f = cache.get(key);
  if (!f) {
    const locale = lang === "fa" ? (kind === "time" ? "fa-IR" : "fa-IR-u-ca-persian") : lang === "ar" ? "ar-EG-u-nu-latn-ca-gregory" : "en-GB";
    const opts: Intl.DateTimeFormatOptions =
      kind === "date"
        ? { year: "numeric", month: "long", day: "numeric" }
        : kind === "short"
          ? { month: "long", day: "numeric" }
          : kind === "weekday"
            ? { weekday: "long", month: "long", day: "numeric" }
            : { hour: "2-digit", minute: "2-digit", hour12: false };
    f = new Intl.DateTimeFormat(locale, { ...opts, timeZone: TZ });
    cache.set(key, f);
  }
  return f;
}

/** Same text whatever spaces, half-spaces and Arabic letter forms it was typed with. */
export const trKey = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c\u200e\u200f]+/g, " ").trim();

export function makeTr(lang: Lang, lookup: (key: string) => string | undefined) {
  const find = (fa: string) => (lang === "fa" ? fa : (lookup(fa) ?? fa));
  /** Text; {0}, {1} … are filled from the arguments. */
  const tr = (fa: string, ...args: (string | number | null | undefined)[]) =>
    args.length ? find(fa).replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? "")) : find(fa);
  return Object.assign(tr, {
    lang,
    dir: LANG_INFO[lang].dir,
    /** The arrow of a «more» link, and of a «back» link. */
    next: lang === "en" ? "→" : "←",
    back: lang === "en" ? "←" : "→",
    /** Text with parts that are React nodes, in the order the language wants them. */
    rich(fa: string, ...nodes: React.ReactNode[]): React.ReactNode {
      const parts = find(fa)
        .split(/(\{\d\})/)
        .filter(Boolean)
        .map((p) => (/^\{\d\}$/.test(p) ? nodes[Number(p[1])] : p));
      return createElement(Fragment, null, ...parts);
    },
    num: (n: number) => n.toLocaleString(lang === "fa" ? "fa-IR" : "en-US"),
    date: (iso: string) => fmt(lang, "date").format(new Date(iso)),
    shortDate: (iso: string) => fmt(lang, "short").format(new Date(iso)),
    weekday: (iso: string) => fmt(lang, "weekday").format(new Date(iso)),
    time: (iso: string) => fmt(lang, "time").format(new Date(iso)),
    /** An average with one decimal: ۷٫۵ or 7.5. */
    avg: (n: number) => n.toLocaleString(lang === "fa" ? "fa-IR" : "en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }),
    /** Latin digits in a code, phone number or clock, as the language writes them. */
    digits: (s: string) => (lang === "fa" ? s.replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]) : s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))),
    /** A result for an element with dir="ltr": the home score on the home team's side. */
    score(home: number, away: number, dash = "-") {
      const n = (x: number) => x.toLocaleString(lang === "fa" ? "fa-IR" : "en-US");
      return lang === "en" ? `${n(home)} ${dash} ${n(away)}` : `${n(away)} ${dash} ${n(home)}`;
    },
    /** The placeholder name «هوادار ۱۲۳۴» in the page's language; real names as they are. */
    fan: (name: string) => (lang === "fa" ? name : name.replace(/^هوادار(?=\s*[\d۰-۹])/, find("هوادار")).replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d)))),
    href: (path: string) => localPath(lang, path),
  });
}

export type BaseTr = ReturnType<typeof makeTr>;
