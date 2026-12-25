"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { getAllPosts, getNews } from "@/lib/content";
import { str, withError } from "@/lib/form";
import type { OtherLang } from "@/lib/i18n/config";
import { sanitizeHtml } from "@/lib/sanitize";
import { hasTranslator, runTranslator, saveTranslateSettings, translateSettings } from "@/lib/translate";
import { getPostTranslations, savePostText, saveTexts, sourceHash, type TextTranslation } from "@/lib/translations";

const BACK = "/admin/translations/";
const ok = (m: string, to = BACK) => redirect(`${to}?ok=${encodeURIComponent(m)}`);
const start = () => void runTranslator(true).catch((e) => console.error("translate:", (e as Error).message));

/** The post and language of an edit form. */
function target(fd: FormData) {
  const post = getAllPosts().find((p) => p.id === Number(str(fd, "id")));
  const lang: OtherLang = str(fd, "lang") === "ar" ? "ar" : "en";
  if (!post) redirect(withError(BACK, "این خبر پیدا نشد."));
  return { post, lang, page: `${BACK}${post.id}/` };
}

export async function saveSettingsAction(fd: FormData) {
  await requireAccess("publish");
  saveTranslateSettings({ on: fd.get("on") === "on", window: Math.min(300, Math.max(0, Math.round(Number(str(fd, "window")) || 0))) });
  redirect(`${BACK}?ok=saved`);
}

export async function runNow() {
  await requireAccess("publish");
  if (!hasTranslator()) redirect(withError(BACK, "اول کلید سرویس ترجمه را روی سرور بگذارید."));
  if (!translateSettings().on) redirect(withError(BACK, "ترجمهٔ خودکار خاموش است؛ اول روشنش کنید."));
  start();
  ok("ترجمه شروع شد؛ چند دقیقهٔ دیگر صفحه را تازه کنید.");
}

/** Older posts than the automatic ones: the next `n` that have no translation. */
export async function translateOlder(fd: FormData) {
  await requireAccess("publish");
  const n = Math.min(200, Math.max(1, Number(str(fd, "n")) || 20));
  const done = getPostTranslations();
  const { queue, window } = translateSettings();
  const add = getNews().slice(window).filter((p) => !(done[p.id]?.en && done[p.id]?.ar) && !queue.includes(p.id)).slice(0, n).map((p) => p.id);
  if (!add.length) redirect(withError(BACK, "خبر قدیمی ترجمه‌نشده‌ای نمانده است."));
  saveTranslateSettings({ queue: [...queue, ...add] });
  if (hasTranslator()) start();
  ok(`${add.length.toLocaleString("fa-IR")} خبر قدیمی در صف ترجمه گذاشته شد.`);
}

export async function saveTranslation(fd: FormData) {
  await requireAccess("publish");
  const { post, lang, page } = target(fd);
  const title = str(fd, "title").slice(0, 300);
  if (!title) redirect(withError(page, "عنوان ترجمه را بنویسید."));
  savePostText(post.id, lang, {
    title,
    excerpt: str(fd, "excerpt").slice(0, 1000),
    content: sanitizeHtml(String(fd.get("content") ?? "").trim()),
    at: new Date().toISOString(),
    src: sourceHash(post),
    edited: true,
  });
  redirect(`${page}?ok=saved`);
}

export async function removeTranslation(fd: FormData) {
  await requireAccess("publish");
  const { post, lang, page } = target(fd);
  savePostText(post.id, lang, undefined);
  redirect(`${page}?ok=deleted`);
}

/** Drops the current text, so the service translates the post again. */
export async function translateAgain(fd: FormData) {
  await requireAccess("publish");
  const { post, lang, page } = target(fd);
  if (!hasTranslator()) redirect(withError(page, "اول کلید سرویس ترجمه را روی سرور بگذارید."));
  if (!translateSettings().on) redirect(withError(page, "ترجمهٔ خودکار خاموش است؛ اول روشنش کنید."));
  const old = getPostTranslations()[post.id]?.[lang];
  // The old text stays on the site until the new one arrives; without a source it counts as out of date.
  if (old) savePostText(post.id, lang, { ...old, edited: undefined, src: "" });
  const { queue } = translateSettings();
  if (!queue.includes(post.id)) saveTranslateSettings({ queue: [...queue, post.id] });
  start();
  ok("ترجمهٔ دوباره شروع شد؛ چند دقیقهٔ دیگر صفحه را تازه کنید.", page);
}

export async function saveText(fd: FormData) {
  await requireAccess("publish");
  const key = str(fd, "key");
  if (!key) redirect(BACK);
  const t: TextTranslation = { en: str(fd, "en").slice(0, 2000) || undefined, ar: str(fd, "ar").slice(0, 2000) || undefined, edited: true };
  saveTexts({ [key]: t });
  redirect(`${BACK}?ok=saved#texts`);
}
