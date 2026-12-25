// Translations of the site's own content: news posts (data/post-translations.json) and short texts
// such as players' names or quiz questions (data/text-translations.json). Made by the translation
// service (lib/translate.ts) and corrected in the panel.

import crypto from "node:crypto";
import { OTHER_LANGS, type OtherLang } from "./i18n/config.ts";
import { trKey } from "./i18n/tr.ts";
import { readStore, writeStore } from "./store.ts";
import type { Post } from "./types";

export type PostText = {
  title: string;
  excerpt: string;
  content: string;
  at: string;
  /** Which Persian text it was made from (sourceHash). */
  src: string;
  /** Corrected by an editor: never replaced by the service. */
  edited?: boolean;
};
export type PostTranslations = Record<string, Partial<Record<OtherLang, PostText>>>;
export type TextTranslation = Partial<Record<OtherLang, string>> & { edited?: boolean };

export const getPostTranslations = () => readStore<PostTranslations>("post-translations", () => ({}));
export const getTexts = () => readStore<Record<string, TextTranslation>>("text-translations", () => ({}));

export const sourceHash = (p: Pick<Post, "title" | "excerpt" | "content">) =>
  crypto.createHash("sha1").update(JSON.stringify([p.title, p.excerpt, p.content])).digest("hex").slice(0, 12);

export function savePostText(id: number, lang: OtherLang, text: PostText | undefined) {
  const all: PostTranslations = getPostTranslations();
  const mine: PostTranslations[string] = { ...all[id], [lang]: text };
  if (!text) delete mine[lang];
  const next: PostTranslations = { ...all, [id]: mine };
  if (!Object.keys(mine).length) delete next[id];
  writeStore("post-translations", next);
}

/** The post with its texts in `lang`, or nothing when it has not been translated. */
export function translatedPost(lang: OtherLang, p: Post): Post | undefined {
  const t = getPostTranslations()[p.id]?.[lang];
  // The editor's own search title and description are Persian: worked out from the translation instead.
  return t && { ...p, title: t.title, excerpt: t.excerpt, content: t.content, seo: undefined };
}

/** The languages a post can be read in. */
export const postLangs = (id: number) => ["fa" as const, ...OTHER_LANGS.filter((l) => getPostTranslations()[id]?.[l])];

export const translatedText = (lang: OtherLang, text: string): string | undefined => getTexts()[trKey(text)]?.[lang];

export function saveTexts(add: Record<string, TextTranslation>) {
  const all = getTexts();
  const next = { ...all };
  for (const [k, v] of Object.entries(add)) next[trKey(k)] = { ...next[trKey(k)], ...v };
  writeStore("text-translations", next);
}

const PERSIAN = /[\u0600-\u06ff]/;
const waiting = () => ((globalThis as { __nsWantTexts?: Set<string> }).__nsWantTexts ??= new Set());

/** Remembers a text without a translation for the next run of the translator. */
export function wantTranslation(text: string) {
  const k = trKey(text);
  if (k.length <= 1500 && PERSIAN.test(k) && waiting().size < 500) waiting().add(k);
}
export const wantedTexts = () => [...waiting()].filter((k) => OTHER_LANGS.some((l) => !getTexts()[k]?.[l]));
export const forgetWanted = (keys: string[]) => keys.forEach((k) => waiting().delete(k));
