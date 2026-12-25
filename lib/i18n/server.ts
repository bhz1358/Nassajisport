// The language of the request being answered, for server components, actions and route handlers.
//   async code:  const tr = await getTr();
//   other server components:  const tr = useTr();

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache, use } from "react";
import type { Post } from "../types";
import { translatedPost, translatedText, wantTranslation } from "../translations";
import { isLang, LANG_HEADER, LANGS, LANG_INFO, localPath, type Lang } from "./config";
import { CLIENT_TEXTS } from "./client-texts";
import { DICT } from "./dict";
import { makeTr, trKey, type Messages } from "./tr";

const BY_KEY = new Map(Object.entries(DICT).map(([k, v]) => [trKey(k), v]));
const fromDict = (lang: Lang, key: string) => (lang === "fa" ? undefined : (DICT[key] ?? BY_KEY.get(trKey(key)))?.[lang === "en" ? 0 : 1]);

const make = (lang: Lang) => {
  const find = (key: string) => fromDict(lang, key) ?? (lang === "fa" ? undefined : translatedText(lang, key));
  const tr = makeTr(lang, find);
  return Object.assign(tr, {
    /**
     * A text kept in the site's data (a team, a player, a quiz question): from the dictionary, else
     * what the translator made of it; a new one is queued for translation and shows in Persian.
     */
    x(text: string | undefined): string {
      if (!text || lang === "fa") return text ?? "";
      if (!/[\u0600-\u06ef\u06fa-\u06ff]/.test(text)) return tr.digits(text); // a season, a year, a shirt number
      const hit = find(text);
      if (hit === undefined) wantTranslation(text);
      return hit ?? text;
    },
    /** News as this language shows it: translated, or in Persian until the translation is there. */
    posts: (list: Post[]): Post[] => (lang === "fa" ? list : list.map((p) => translatedPost(lang, p) ?? p)),
    /** How many of them can be read in this language (search engines only get those). */
    readable: (list: Post[]): number => (lang === "fa" ? list.length : list.filter((p) => translatedPost(lang, p)).length),
    /** Canonical address and the same page in the other languages, for a page's metadata. */
    alt(path: string, langs: readonly Lang[] = LANGS) {
      const here = langs.includes(lang) ? lang : "fa";
      return {
        canonical: localPath(here, path),
        ...(langs.length > 1 ? { languages: { ...Object.fromEntries(langs.map((l) => [LANG_INFO[l].locale, localPath(l, path)])), "x-default": path } } : {}),
      };
    },
  });
};

export type Tr = ReturnType<typeof make>;
const MADE: Record<Lang, Tr> = { fa: make("fa"), en: make("en"), ar: make("ar") };

export const getLang = cache(async (): Promise<Lang> => {
  const v = (await headers()).get(LANG_HEADER);
  return isLang(v) ? v : "fa";
});
export const getTr = cache(async (): Promise<Tr> => MADE[await getLang()]);
export const useTr = (): Tr => use(getTr());

/** redirect() that stays in the visitor's language: const redirect: Go = await getRedirect(); */
export type Go = (path: string) => never;
export async function getRedirect(): Promise<Go> {
  const lang = await getLang();
  return (path) => redirect(localPath(lang, path));
}

/** What client components need in this language (nothing for Persian). */
export const clientMessages = (lang: Lang): Messages =>
  lang === "fa" ? {} : Object.fromEntries(CLIENT_TEXTS.map((k) => [k, fromDict(lang, k)]).filter((e): e is [string, string] => !!e[1]));
