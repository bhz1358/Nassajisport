// Turns posts of the site's Telegram channel into news posts. A bot (admin of the
// channel) receives the channel's posts; every few minutes on page views (or with the
// admin's «بررسی همین الان») they are read with getUpdates. Posts starting with ✅ (or 🎱) become
// news; their photo is fitted to the 16:9 frame, a post without one gets a cover.
//
// TELEGRAM_BOT_TOKEN (in /etc/nassaji.env) is the bot's token; TELEGRAM_API can point at
// a relay when api.telegram.org can't be reached from the server.

import { ensureFanCategory, publishFanReport } from "./fan-publish";
import { FAN_TAG, findReport, readCredit } from "./fan-channel.ts";
import { creditHtml, FAN_CATEGORY, getFanReports, textToHtml, type FanReport } from "./fan-reports";
import { getAllPosts, getCategories, normalizePath, nextPostId, savePosts } from "./content";
import { autoCover } from "./auto-cover";
import { getLeague } from "./league";
import { repeated } from "./same-photo.ts";
import { resolveUpload, saveNewsPhoto, saveUpload, saveUploadAsWebp } from "./media";
import { backupState } from "./backup";
import { hasBaleToken, sendBale, siteUrl } from "./bale-login";
import { draftFromSheet, draftTarget, emptySheet, publishDraft, saveDraft, type SheetDraft } from "./sheet-import";
import { ocrAvailable, readSheet } from "./sheet-ocr";
import { sanitizeHtml } from "./sanitize.ts";
import { autoExcerpt, fillImageAlts, findTags, firstImage, plainText } from "./seo-auto.ts";
import { HOME_TEAM, MIDNIGHT_CATEGORY } from "./site";
import { slugify } from "./slug.ts";
import { getSquad } from "./squad";
import { fetchRetry, networkReason } from "./net-tuning.ts";
import { readStore, writeStore } from "./store";
import { hasMidnightMark, hasOldMark, isForSite, isMidnight, isSignOff, paragraphsToHtml, parsePost } from "./telegram-parse.ts";
import { commentaryText, isCommentaryPost, matchAt, putLine } from "./match-commentary";
import { fixtureKey } from "./predict-score";
import { telegramGet } from "./telegram-net.ts";
import { channelName, parseWebPage, type WebPost } from "./telegram-web.ts";
import type { Post } from "./types";

export type TelegramState = {
  enabled: boolean;
  /** Channel @username (without @) or numeric id; posts from other chats are ignored. */
  channel: string;
  /** Minutes between checks. */
  every: number;
  offset?: number;
  /** "chatId:messageId" → post id, so a post is never made twice and edits update it. */
  processed: Record<string, number>;
  lastSync?: string;
  lastError?: string;
  /** What the last check saw, so the admin can tell the bot is reading the channel. */
  lastSeen?: { posts: number; withoutMark: number; otherChats: string[] };
  /**
   * Posts with #ترکیب tried as a match sheet ("chatId:messageId" → when). "ok:<when>" once read; a
   * post that failed is tried again when it is edited in the channel.
   */
  sheets?: Record<string, string>;
  /** The last #ترکیب: when, the teams read or why not, and its photos (to try again from the panel). */
  lastSheet?: { at: string; teams?: string; error?: string; files?: string[]; text?: string; date?: number };
  log: { at: string; postId: number; title: string; action: "created" | "updated" }[];
};

const DEFAULT: TelegramState = { enabled: true, channel: "", every: 30, processed: {}, log: [] };
export const telegramState = (): TelegramState => ({ ...DEFAULT, ...readStore<Partial<TelegramState>>("telegram", () => ({})) });
const saveState = (patch: Partial<TelegramState>) => writeStore("telegram", { ...telegramState(), ...patch });

const token = () => process.env.TELEGRAM_BOT_TOKEN?.trim() ?? "";
const api = () => (process.env.TELEGRAM_API || "https://api.telegram.org").replace(/\/$/, "");
export const hasToken = () => !!token();
/** Never let the token reach a message shown in the panel. */
const hide = (s: string) => (token() ? s.split(token()).join("***") : s);

async function call<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetchRetry(`${api()}/bot${token()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      cache: "no-store",
    });
  } catch (e) {
    throw new Error(hide(`اتصال به تلگرام برقرار نشد، حتی بعد از ۳ بار تلاش (${networkReason(e)}). اگر این تکرار شد، اتصال سرور به تلگرام ناپایدار است و به پروکسی یا واسط نیاز دارد.`));
  }
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!data.ok) {
    const why = data.description ?? `HTTP ${res.status}`;
    if (res.status === 401) throw new Error("توکن ربات درست نیست (TELEGRAM_BOT_TOKEN را بررسی کنید).");
    if (res.status === 409) throw new Error("برای این ربات webhook تنظیم شده؛ باید برداشته شود (deleteWebhook) تا سایت بتواند پیام‌ها را بخواند.");
    throw new Error(hide(`تلگرام خطا داد: ${why}`));
  }
  return data.result as T;
}

async function download(fileId: string): Promise<{ buffer: Buffer; name: string }> {
  const f = await call<{ file_path?: string; file_size?: number }>("getFile", { file_id: fileId });
  if (!f.file_path) throw new Error("فایل در تلگرام پیدا نشد (فایل‌های بیشتر از ۲۰ مگابایت را ربات نمی‌تواند بگیرد).");
  let res: Response;
  try {
    res = await fetchRetry(`${api()}/file/bot${token()}/${f.file_path}`, { cache: "no-store", timeoutMs: 90_000 });
  } catch (e) {
    throw new Error(hide(`دانلود فایل از تلگرام انجام نشد (${networkReason(e)}).`));
  }
  if (!res.ok) throw new Error(`دانلود فایل از تلگرام انجام نشد (HTTP ${res.status}).`);
  return { buffer: Buffer.from(await res.arrayBuffer()), name: f.file_path.split("/").pop() || "file" };
}

/** Who the bot is: for the panel's «تست اتصال». */
export const botInfo = () => call<{ username: string; first_name: string }>("getMe");

type TgMessage = {
  message_id: number;
  chat: { id: number; username?: string; title?: string };
  date: number;
  text?: string;
  caption?: string;
  photo?: { file_id: string; file_unique_id?: string; width: number; height: number; file_size?: number }[];
  animation?: { file_unique_id?: string };
  video?: { file_id: string; file_unique_id?: string; file_size?: number; mime_type?: string };
  /** A file; a photo sent "as file" (uncompressed) comes this way. */
  document?: { file_id: string; file_unique_id?: string; file_size?: number; mime_type?: string };
  media_group_id?: string;
};
type TgUpdate = { update_id: number; channel_post?: TgMessage; edited_channel_post?: TgMessage };

const fromChannel = (m: TgMessage, channel: string) => {
  const c = channel.trim().replace(/^@/, "").replace(/^https?:\/\/t\.me\//, "").toLowerCase();
  return !c || m.chat.username?.toLowerCase() === c || String(m.chat.id) === c;
};

/** Photos and videos of the post (an album arrives as several messages), saved on the site. */
async function saveMedia(messages: TgMessage[], title: string) {
  const photos: string[] = [];
  const videos: string[] = [];
  for (const m of messages) {
    if (m.photo?.length) {
      const best = [...m.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0];
      const { buffer } = await download(best.file_id);
      photos.push(await saveNewsPhoto(new File([new Uint8Array(buffer)], `${slugify(title).slice(0, 40) || "telegram"}.jpg`, { type: "image/jpeg" })));
    } else if (m.document && /^image\/(jpeg|png|webp)$/.test(m.document.mime_type ?? "") && (m.document.file_size ?? 0) <= 20 * 1024 * 1024) {
      // A photo sent "as a file", in full quality.
      const type = m.document.mime_type!;
      const { buffer } = await download(m.document.file_id);
      photos.push(await saveNewsPhoto(new File([new Uint8Array(buffer)], `${slugify(title).slice(0, 40) || "telegram"}.${type.split("/")[1].replace("jpeg", "jpg")}`, { type })));
    } else if (m.video && (m.video.file_size ?? 0) <= 20 * 1024 * 1024 && /mp4|webm/.test(m.video.mime_type ?? "video/mp4")) {
      const { buffer, name } = await download(m.video.file_id);
      const ext = name.endsWith(".webm") ? ".webm" : ".mp4";
      videos.push(await saveUpload(new File([new Uint8Array(buffer)], `${slugify(title).slice(0, 40) || "telegram"}${ext}`)));
    }
  }
  return { photos: await withoutCopies(photos), videos };
}

/** An album can hold one photo twice (sent normally and as a file). */
async function withoutCopies(photos: string[]) {
  const extra = await repeated(photos, resolveUpload);
  return photos.filter((_, i) => !extra.has(i));
}

/** One channel post, from the bot or from the channel's web page. */
type Source = { id: number; date: number; text: string; /** The fan report it came from. */ report?: FanReport; /** For «روایات نیمه شب», wherever its 🎱 is. */ midnight?: boolean; media: (title: string) => Promise<{ photos: string[]; videos: string[] }> };

/** Builds (or rebuilds) the news post for one channel post: published at once, unless a run over past posts asks for drafts. */
async function buildPost(src: Source, existing: Post | undefined, draft = false): Promise<Post> {
  const parsed = parsePost(src.text);
  const title = parsed.title || "خبر";
  // #خبرنگار_هوادار: a fan's report, under the fan's name and in its own category.
  const isFan = parsed.tags.includes(FAN_TAG) || !!src.report;
  const credit = readCredit(isFan ? parsed.paragraphs : []);
  const fanName = isFan ? (credit.name ?? src.report?.fanName) : undefined;
  if (isFan) ensureFanCategory();
  const text = !isFan ? paragraphsToHtml(parsed.paragraphs) : credit.cut && src.report ? textToHtml(src.report.text) : paragraphsToHtml(credit.paragraphs);
  // Media only when the post is new: edits change text, not pictures already saved.
  const media = existing ? { photos: [], videos: [] } : await src.media(title);
  // No photo: a cover with the logos of the teams the post is about.
  const featuredImage = existing?.featuredImage ?? media.photos[0] ?? (await autoCover(title, parsed.paragraphs.join(" ")));
  const extra = [
    // An edit in the channel changes the text only: the post keeps its pictures and videos.
    ...(existing?.content.match(/<figure\b[\s\S]*?<\/figure>|<p>\s*<img\b[^>]*>\s*<\/p>|<video\b[\s\S]*?<\/video>/g) ?? []),
    ...media.photos.slice(1).map((u) => `<p><img src="${u}" alt=""></p>`),
    ...media.videos.map((u) => `<video src="${u}" controls playsinline preload="metadata"></video>`),
    fanName ? creditHtml(fanName) : "",
  ].join("");
  const content = fillImageAlts(sanitizeHtml(text + extra), title);
  const squad = getSquad();
  const tags = [
    ...new Set([
      ...parsed.tags,
      ...findTags(`${title} ${plainText(content)}`, [HOME_TEAM, ...getLeague().standings.map((r) => r.team)], [...squad.players.map((p) => p.name), ...squad.staff.map((s) => s.name)]),
    ]),
  ];
  const cats = getCategories();
  const category = (cats.find((c) => c.slug === "news") ?? cats[0])?.slug;
  const posts = getAllPosts();
  let path = existing?.path;
  if (!path) {
    const base = slugify(title).slice(0, 80) || `news-${src.id}`;
    path = normalizePath(`/${base}/`);
    for (let n = 2; posts.some((p) => normalizePath(p.path) === path); n++) path = normalizePath(`/${base}-${n}/`);
  }
  return {
    ...(existing ?? {}),
    id: existing?.id ?? nextPostId(),
    type: "post",
    title,
    slug: path.split("/").filter(Boolean).pop() ?? slugify(title),
    path,
    date: existing?.date ?? new Date(src.date * 1000).toISOString(),
    modified: new Date().toISOString(),
    author: fanName ?? existing?.author ?? "تحریریه نساجی اسپرت",
    excerpt: autoExcerpt(content),
    content,
    // 🎱: «روایات نیمه شب», also when the mark is put on by an edit.
    categories: (src.midnight ?? isMidnight(src.text)) && !existing?.categories.includes(MIDNIGHT_CATEGORY.slug) ? [MIDNIGHT_CATEGORY.slug] : existing?.categories ?? (isFan ? [FAN_CATEGORY.slug, "news"] : category ? [category] : []),
    tags,
    featuredImage: featuredImage ?? firstImage(content),
    status: existing?.status ?? (draft ? "draft" : "publish"),
    createdBy: existing?.createdBy ?? "telegram",
  };
}

/**
 * The same channel post has one key whether the bot or the web page found it
 * ("@channel:123"); posts of a channel without a public name keep "chatId:123".
 */
const keyOf = (chat: { id?: number; username?: string }, messageId: number) =>
  chat.username ? `@${chat.username.toLowerCase()}:${messageId}` : `${chat.id}:${messageId}`;
const findProcessed = (processed: Record<string, number>, chat: { id?: number; username?: string }, messageId: number) =>
  processed[keyOf(chat, messageId)] ?? (chat.id !== undefined ? processed[`${chat.id}:${messageId}`] : undefined);

const uidsOf = (m: TgMessage) => [...(m.photo ?? []), m.video, m.animation, m.document].map((f) => f?.file_unique_id).filter((u): u is string => !!u);

/** A fan report sent to an admin before the mark changed, forwarded to the channel now. */
const isOldFanPost = (text: string) => hasOldMark(text) && parsePost(text).tags.includes(FAN_TAG);

/** The fan report this channel post carries (sent to an admin by the bot, then put in the channel). */
const reportOf = (messages: TgMessage[], text: string) => {
  const { title, tags } = parsePost(text);
  return findReport(getFanReports(), messages.flatMap(uidsOf), title, tags.includes(FAN_TAG));
};

/**
 * Publishes a pending fan report as it stands in the channel: its text and its choice of photos,
 * with the files the fan sent (the bot can't fetch videos over 20 MB back from Telegram).
 */
async function publishFromChannel(r: FanReport, messages: TgMessage[], text: string): Promise<Post> {
  const parsed = parsePost(text);
  const credit = readCredit(parsed.paragraphs);
  const uids = messages.flatMap(uidsOf);
  const sent = r.tg ?? [];
  const byFile = sent.some((f) => uids.includes(f.uid));
  // Left out in the channel = left out on the site; a file Telegram never had stays in.
  const keep = (src: string) => !byFile || !sent.some((f) => f.src === src && !f.apart && !uids.includes(f.uid));
  const title = parsed.title || r.title;
  const added = byFile ? messages.filter((m) => !uidsOf(m).some((u) => sent.some((f) => f.uid === u))) : [];
  return publishFanReport(
    {
      ...r,
      title,
      text: credit.cut ? r.text : credit.paragraphs.join("\n\n"),
      fanName: credit.name ?? r.fanName,
      photos: r.photos.filter(keep),
      video: r.video && keep(r.video) ? r.video : undefined,
    },
    { by: "telegram", extra: added.length ? await saveMedia(added, title) : undefined, tags: parsed.tags },
  );
}

/** Reads new channel posts and makes or updates news posts. */
export type SyncResult = { ok: true; created: number; updated: number; seen: number; withoutMark: number; otherChats: string[] } | { ok: false; error: string };

/** One check at a time in the whole server: the panel's button during an automatic check waits for that one. */
export function syncTelegram(): Promise<SyncResult> {
  const g = globalThis as { __nsTelegramSync?: Promise<SyncResult> };
  return (g.__nsTelegramSync ??= readChannel().finally(() => (g.__nsTelegramSync = undefined)));
}

async function readChannel(): Promise<SyncResult> {
  if (!hasToken()) return { ok: false, error: "توکن ربات تنظیم نشده (TELEGRAM_BOT_TOKEN در فایل /etc/nassaji.env)." };
  const state = telegramState();
  let created = 0;
  let updated = 0;
  let seen = 0;
  let withoutMark = 0;
  const otherChats = new Set<string>();
  try {
    const updates = await call<TgUpdate[]>("getUpdates", { offset: state.offset, timeout: 0, limit: 100, allowed_updates: ["channel_post", "edited_channel_post"] });
    // An album arrives as several messages with the same media_group_id: handled together.
    const groups = new Map<string, { messages: TgMessage[]; edited: boolean; lastUpdate: number }>();
    for (const u of updates) {
      const m = u.channel_post ?? u.edited_channel_post;
      if (!m) continue;
      if (!fromChannel(m, state.channel)) {
        otherChats.add(m.chat.username ? `@${m.chat.username}` : m.chat.title ?? String(m.chat.id));
        continue;
      }
      if (u.channel_post && (m.caption || m.text)) {
        seen++;
        if (!isForSite(m.caption ?? m.text ?? "") && !isOldFanPost(m.caption ?? m.text ?? "")) withoutMark++;
      }
      const key = m.media_group_id ? `g${m.chat.id}:${m.media_group_id}` : `${m.chat.id}:${m.message_id}`;
      const g = groups.get(key) ?? { messages: [], edited: false, lastUpdate: u.update_id };
      // A post edited before it was read comes once as posted and once per edit: only its last
      // version counts, or its photo would be saved as many times.
      const before = g.messages.findIndex((x) => x.message_id === m.message_id);
      if (before < 0) g.messages.push(m);
      else g.messages[before] = m;
      g.edited ||= !!u.edited_channel_post;
      g.lastUpdate = Math.max(g.lastUpdate, u.update_id);
      groups.set(key, g);
    }
    let offset = state.offset;
    const processed = { ...state.processed };
    const log = [...state.log];
    for (const u of updates) {
      const m = u.channel_post ?? u.edited_channel_post;
      const key = m ? (m.media_group_id ? `g${m.chat.id}:${m.media_group_id}` : `${m.chat.id}:${m.message_id}`) : "";
      const g = groups.get(key);
      if (g && g.lastUpdate === u.update_id) {
        const main = g.messages.find((x) => x.caption || x.text) ?? g.messages[0];
        const existingId = g.messages.map((x) => findProcessed(processed, x.chat, x.message_id)).find(Boolean);
        const text = main.caption ?? main.text ?? "";
        const existing = existingId ? getAllPosts().find((p) => p.id === existingId) : undefined;
        if (isLineupPost(text)) await readLineupPost(g.messages, text);
        if (isCommentaryPost(text)) {
          // A line of the match's text commentary (an edited post updates its line).
          const f = matchAt(main.date * 1000);
          const line = commentaryText(text, isSignOff);
          if (f && line) putLine(fixtureKey(f), { id: keyOf(main.chat, main.message_id), at: new Date(main.date * 1000).toISOString(), text: line });
        }
        // Posts made under the old mark (🌍) keep following their channel post.
        const wanted = isForSite(text) || (existing ? hasOldMark(text) : isOldFanPost(text));
        const report = wanted ? reportOf(g.messages, text) : undefined;
        const src: Source = { id: main.message_id, date: main.date, text, report, media: (title) => saveMedia(g.messages, title) };
        if (existing && wanted) {
          const post = await buildPost(src, existing);
          savePosts(getAllPosts().map((p) => (p.id === post.id ? post : p)));
          log.unshift({ at: new Date().toISOString(), postId: post.id, title: post.title, action: "updated" });
          updated++;
        } else if (!existing && report?.postId && getAllPosts().some((p) => p.id === report.postId)) {
          // Already published (in the panel, or by another admin's post): not made twice.
          processed[keyOf(main.chat, main.message_id)] = report.postId;
        } else if (!existing && wanted) {
          const pending = report?.status === "pending" ? report : undefined;
          const post = pending ? await publishFromChannel(pending, g.messages, text) : await buildPost(src, undefined);
          if (!pending) savePosts([post, ...getAllPosts()]);
          processed[keyOf(main.chat, main.message_id)] = post.id;
          log.unshift({ at: new Date().toISOString(), postId: post.id, title: post.title, action: "created" });
          created++;
        }
      }
      // Advance past each handled update, so a failure later retries only what's left.
      offset = u.update_id + 1;
      saveState({ offset, processed, log: log.slice(0, 30) });
    }
    const lastSeen = { posts: seen, withoutMark, otherChats: [...otherChats] };
    saveState({ lastSync: new Date().toISOString(), lastError: undefined, lastSeen });
    return { ok: true, created, updated, seen, withoutMark, otherChats: lastSeen.otherChats };
  } catch (e) {
    const error = hide((e as Error).message);
    saveState({ lastSync: new Date().toISOString(), lastError: error });
    return { ok: false, error };
  }
}

// ---------------------------------------------------------------- #ترکیب: the match sheet from the channel

/** A post tagged #ترکیب (also #ترکیب_بازی…) carries the pre-match sheet photo. */
export const isLineupPost = (text: string) => /#ترکیب/u.test(text);

/** Tells the admins who receive the backup in Bale. */
async function tellAdmins(text: string) {
  if (!hasBaleToken()) return;
  for (const c of backupState().chats) await sendBale(c.id, text).catch(() => undefined);
}

/**
 * Reads a #ترکیب post (its photo or photos, and its text) and publishes the match report. The
 * admins are told what to check; a report they saved themselves is never replaced.
 */
async function readLineupPost(messages: TgMessage[], text: string) {
  const s = telegramState();
  const first = messages[0];
  const key = `${first.chat.id}:${first.media_group_id ?? first.message_id}`;
  if (s.sheets?.[key]?.startsWith("ok:")) return;
  // An edit of a post already tried comes again only when the earlier try failed.
  // Photos (the largest size of each), and image files sent uncompressed.
  const files = messages.flatMap((m) =>
    m.photo?.length
      ? [[...m.photo].sort((a, b) => b.width * b.height - a.width * a.height)[0].file_id]
      : m.document && /^image\//.test(m.document.mime_type ?? "") && (m.document.file_size ?? 0) <= 20 * 1024 * 1024
        ? [m.document.file_id]
        : [],
  );
  const mark = (v: string) =>
    saveState({ sheets: { ...Object.fromEntries(Object.entries(telegramState().sheets ?? {}).filter(([k]) => k !== key).slice(-50)), [key]: v } });
  mark(new Date().toISOString());
  const r = await readLineupFiles(files, text, first.date);
  if (r.ok) {
    const done = publishDraft(r.draft);
    // Nothing read, only the photo is up: an edit of the post is tried again.
    if (r.players) mark(`ok:${new Date().toISOString()}`);
    // Everything read for sure: nothing left to check.
    const look = r.draft.check.slice(1);
    if ("id" in done && !look.length) saveDraft(null);
    const list = look.length ? `\n\nاین‌ها را نگاه کنید:\n${look.slice(0, 15).map((c) => `• ${c}`).join("\n")}\n\nاصلاح در پنل:\n${r.link}` : "";
    await tellAdmins(
      "id" in done
        ? `📋 گزارش بازی ${r.teams} از پست #ترکیب منتشر شد${r.players ? "" : " (نام بازیکنان خوانده نشد؛ فعلاً فقط عکس)"}:\n${siteUrl()}/match-reports/${encodeURIComponent(done.id)}/${list}`
        : `📋 ترکیب ${r.teams} از کانال خوانده شد ولی منتشر نشد: ${done.waits}.\nبررسی و ذخیره در پنل:\n${r.link}`,
    );
  } else await tellAdmins(`⚠️ پست #ترکیب کانال خوانده نشد: ${r.error}\nبرای خواندن دوباره، متن پست را در کانال ویرایش کنید یا در پنل ← گزارش بازی‌ها «خواندن دوباره از کانال» را بزنید.`);
}

type LineupResult = { ok: true; draft: SheetDraft; players: number; teams: string; target: string; link: string } | { ok: false; error: string };

/**
 * Reads the sheet photos (Telegram file ids) and the post's text into the report draft. Of several
 * photos the one with the most players read wins. `players`: how many starters were read.
 */
async function readLineupFiles(files: string[], text = "", date?: number): Promise<LineupResult> {
  try {
    const match = date ? matchAt(date * 1000) : undefined;
    const canRead = await ocrAvailable();
    let best: { raw: ReturnType<typeof emptySheet>; image?: string; players: number } = { raw: emptySheet(), players: -1 };
    for (const id of files) {
      const { buffer } = await download(id);
      // A photo that is no match sheet (a poster of the line-up) can't be read as one: it is still shown.
      const raw = canRead ? await readSheet(buffer).catch(() => emptySheet()) : emptySheet();
      const players = raw.home.starters.length + raw.away.starters.length + raw.home.subs.length + raw.away.subs.length;
      if (players <= best.players) continue;
      // Telegram's photos are JPEG; one sent as a file may be PNG or WebP.
      const kind = buffer[0] === 0x89 ? "png" : buffer.toString("latin1", 8, 12) === "WEBP" ? "webp" : "jpeg";
      const image = await saveUploadAsWebp(new File([new Uint8Array(buffer)], `match-sheet.${kind}`, { type: `image/${kind}` }), 2000);
      best = { raw: players < 6 ? emptySheet() : raw, image, players };
    }
    const read = draftFromSheet(best.raw, best.image, { text, match });
    const players = read.report.home.starters.length + read.report.away.starters.length;
    if (!players && !files.length) throw new Error("پست #ترکیب نه عکس داشت و نه نام بازیکنان.");
    if (!players && !match)
      throw new Error(canRead ? "در عکس برگهٔ ترکیب خوانده نشد (عکس صاف و واضح از برگهٔ رسمی لازم است)." : "برنامهٔ خواندن متن (tesseract) روی سرور نصب نیست؛ deploy/update.sh را اجرا کنید.");
    const draft = { ...read, check: ["این خواندن از پست #ترکیب کانال تلگرام است", ...read.check] };
    saveDraft(draft);
    const teams = `${draft.report.home.team} - ${draft.report.away.team}`;
    const error = players ? undefined : "نام بازیکنان خوانده نشد؛ فقط عکس";
    saveState({ lastSheet: { at: new Date().toISOString(), teams, error, files, text, date } });
    const target = draftTarget(draft);
    return { ok: true, draft, players, teams, target, link: `${siteUrl()}/admin/match-reports/${encodeURIComponent(target)}/?draft=1` };
  } catch (e) {
    const error = hide((e as Error).message);
    saveState({ lastSheet: { at: new Date().toISOString(), error, files, text, date } });
    return { ok: false, error };
  }
}

/** The panel's «خواندن دوباره از کانال»: the last #ترکیب post's photos, read again. */
export async function rereadLastLineup(): Promise<LineupResult> {
  if (!hasToken()) return { ok: false, error: "توکن ربات تلگرام تنظیم نشده است." };
  const last = telegramState().lastSheet;
  const files = last?.files;
  if (!files?.length)
    return { ok: false, error: "عکس آخرین پست #ترکیب نگه داشته نشده (پست قبل از این به‌روزرسانی بوده). متن همان پست را در کانال کمی ویرایش کنید تا دوباره خوانده شود، یا عکس را همین‌جا بدهید." };
  return readLineupFiles(files, last?.text, last?.date);
}

/** Kick-off of a Nassaji match within 5 hours ahead or 2 hours behind: the channel is checked every 5 minutes (by the scheduler too, so even with no visitors). */
export function matchDayWindow(now = Date.now()) {
  return getLeague().fixtures.some((f) => {
    if (f.home !== HOME_TEAM && f.away !== HOME_TEAM) return false;
    const t = Date.parse(f.date);
    // A match still being played past the 2 hours (stoppages, a delayed start) keeps the window open.
    return (t - 5 * 3_600_000 <= now && now <= t + 2 * 3_600_000) || f.status === "live";
  });
}

let running = false;

/** Called on page views and by the scheduler: checks the channel every few minutes when switched on. */
export function maybeTelegramSync() {
  const s = telegramState();
  if (!s.enabled || !hasToken() || running) return;
  const every = matchDayWindow() ? 5 : Math.max(5, s.every);
  if (s.lastSync && Date.now() - Date.parse(s.lastSync) < every * 60_000 - 10_000) return;
  running = true;
  saveState({ lastSync: new Date().toISOString() });
  syncTelegram()
    .catch(() => {})
    .finally(() => {
      running = false;
    });
}

// ---------------------------------------------------------------- first import from the channel's past posts

export type BackfillItem = {
  id: number;
  date: string;
  title: string;
  text: string;
  photos: string[];
  videos: string[];
  postId?: number;
  /** 🎱: for «روایات نیمه شب». */
  midnight?: boolean;
  /** News already, but not in «روایات نیمه شب»: this post is moved there. */
  moveId?: number;
  /** Already news before this import (made by the bot or an earlier run). */
  existed?: boolean;
  /** Left out of this run (not ticked in the list). */
  skip?: boolean;
  error?: string;
};
/** ✅ posts (news) or 🎱 posts («روایات نیمه شب»). */
export type PastKind = "news" | "midnight";
export type Backfill = {
  status: "idle" | "searching" | "preview" | "running" | "done";
  from?: string;
  to?: string;
  /** How many channel posts were looked at while searching the range. */
  scanned?: number;
  items: BackfillItem[];
  startedAt?: string;
  finishedAt?: string;
  error?: string;
  /** This run's choice: publish the posts or keep them as drafts. */
  mode?: "publish" | "draft";
  /** Which posts were looked for. */
  kind?: PastKind;
};
export const backfillState = (): Backfill => ({ status: "idle", items: [], ...readStore<Partial<Backfill>>("telegram-backfill", () => ({})) });
const saveBackfill = (b: Backfill) => writeStore("telegram-backfill", b);

const web = () => (process.env.TELEGRAM_WEB || "https://t.me").replace(/\/$/, "");
const MAX_PAGES = 600; // about 12,000 posts

async function webPage(channel: string, before?: number) {
  let res: Response;
  try {
    res = await telegramGet(`${web()}/s/${encodeURIComponent(channel)}${before ? `?before=${before}` : ""}`, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36", "Accept-Language": "fa" },
    });
  } catch (e) {
    throw new Error(`صفحه‌ی کانال در t.me باز نشد (${networkReason(e)}). اتصال سرور به تلگرام (تونل) را بررسی کنید و دوباره دکمه را بزنید.`);
  }
  if (!res.ok) throw new Error(`صفحه‌ی کانال در t.me جواب نداد (HTTP ${res.status}).`);
  return parseWebPage(await res.text());
}

/**
 * Where to start reading for posts up to `end`: a post id with only later posts from it on.
 * Post ids grow with time, so the span is halved until it is about a page long.
 */
async function pageAt(channel: string, end: number, newest: WebPost[]): Promise<number | undefined> {
  const first = newest.reduce((a, b) => (a.id < b.id ? a : b));
  if (Date.parse(first.date) <= end) return undefined;
  let low = 1;
  let high = first.id;
  while (high - low > 20) {
    const mid = Math.floor((low + high) / 2);
    const times = (await webPage(channel, mid)).map((p) => Date.parse(p.date));
    // Nothing before `mid` (deleted posts), or all of it within reach: look later.
    if (!times.length || Math.max(...times) <= end) low = mid;
    else high = mid;
    if (times.length && Math.max(...times) > end && Math.min(...times) <= end) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return high;
}

/**
 * Looks through the channel's past posts (newest to oldest) for those between `from` and `to` that
 * start with ✅ (`news`) or carry 🎱 (`midnight`), and keeps them as a list to check
 * before anything is made. Runs in the background: months of posts take minutes.
 */
export function startPreview(from: string, to: string, kind: PastKind): { ok: true } | { ok: false; error: string } {
  const channel = channelName(telegramState().channel);
  if (!channel || /^-?\d+$/.test(channel)) return { ok: false, error: "برای خواندن پست‌های قبلی، آیدی عمومی کانال (مثل @nassajisport) را در تنظیمات وارد کنید." };
  if (backfilling) return { ok: false, error: "گشتن در کانال یا ساخت خبرها هنوز در جریان است؛ صبر کنید تا تمام شود." };
  backfilling = true;
  const base = { from, to, kind };
  saveBackfill({ ...base, status: "searching", scanned: 0, items: [] });
  void (async () => {
    const start = Date.parse(from);
    const end = Date.parse(to);
    const found = new Map<number, BackfillItem>();
    let scanned = 0;
    let before: number | undefined;
    let error: string | undefined;
    const list = () => [...found.values()].sort((a, b) => a.id - b.id);
    try {
      const { processed } = telegramState();
      const byId = new Map(getAllPosts().map((p) => [p.id, p]));
      const newest = await webPage(channel);
      if (!newest.length) error = "در صفحه‌ی وب کانال پستی پیدا نشد. کانال باید عمومی باشد (آیدی داشته باشد) و آیدی در تنظیمات درست باشد.";
      // A range in the past: jump to its end instead of reading every post since.
      else before = await pageAt(channel, end, newest);
      for (let page = 0; !error; page++) {
        const posts = before ? await webPage(channel, before) : newest;
        if (!posts.length) break;
        scanned += posts.length;
        for (const p of posts) {
          const t = Date.parse(p.date);
          const midnight = hasMidnightMark(p.text);
          if (t < start || t > end || !(kind === "midnight" ? midnight : isForSite(p.text) && !midnight)) continue;
          const made = findProcessed(processed, { username: channel }, p.id);
          const move = midnight && made && byId.get(made)?.categories.includes(MIDNIGHT_CATEGORY.slug) === false;
          const item = { id: p.id, date: p.date, title: parsePost(p.text).title || "خبر", text: p.text, photos: p.photos, videos: p.videos, midnight };
          found.set(p.id, move ? { ...item, moveId: made } : { ...item, postId: made, existed: !!made });
        }
        const oldest = Math.min(...posts.map((p) => p.id));
        const oldestAt = Math.min(...posts.map((p) => Date.parse(p.date)));
        // Pages go back in time: once the oldest post on a page is before the range, stop.
        if (oldestAt < start || oldest <= 1 || oldest === before) break;
        before = oldest;
        if (page + 1 >= MAX_PAGES) {
          error = `کانال پست زیادی دارد؛ فقط تا ${new Date(oldestAt).toLocaleDateString("fa-IR")} گشته شد. برای قبل از آن، همان تاریخ را در «تا تاریخ» بنویسید و دوباره بگردید.`;
          break;
        }
        saveBackfill({ ...base, status: "searching", scanned, items: list() });
        await new Promise((r) => setTimeout(r, 150));
      }
    } catch (e) {
      error = (e as Error).message;
    } finally {
      backfilling = false;
      saveBackfill({ ...base, status: "preview", scanned, items: list(), error });
    }
  })();
  return { ok: true };
}

/** Photos and videos of a web post, saved on the site (photos fitted to the 16:9 frame). */
async function saveWebMedia(item: BackfillItem, title: string) {
  const photos: string[] = [];
  const videos: string[] = [];
  const name = slugify(title).slice(0, 40) || "telegram";
  for (const url of item.photos) {
    const res = await telegramGet(url, { timeoutMs: 60_000 });
    if (!res.ok) continue;
    photos.push(await saveNewsPhoto(new File([new Uint8Array(await res.arrayBuffer())], `${name}.jpg`, { type: "image/jpeg" })));
  }
  for (const url of item.videos) {
    const res = await telegramGet(url, { timeoutMs: 120_000 });
    if (!res.ok) continue;
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > 25 * 1024 * 1024) continue;
    videos.push(await saveUpload(new File([buf], `${name}.mp4`, { type: "video/mp4" })));
  }
  return { photos: await withoutCopies(photos), videos };
}

let backfilling = false;

/** Is a run going on in this server process? ("running" in the store may be left from a restart.) */
export const backfillRunning = () => backfilling;

/** Makes the news posts of the previewed list, oldest first, in the background. */
export function startBackfill(ids: number[], mode: "publish" | "draft"): { ok: true } | { ok: false; error: string } {
  const prev = backfillState();
  if (backfilling) return { ok: false, error: "گشتن در کانال یا ساخت خبرها در جریان است." };
  // Only the ticked posts are made; a post with an error can be ticked to try again.
  const chosen = new Set(ids);
  const b: Backfill = { ...prev, mode, items: prev.items.map((i) => (i.postId ? i : { ...i, skip: !chosen.has(i.id), error: chosen.has(i.id) ? undefined : i.error })) };
  saveBackfill(b);
  if (!chosen.size) return { ok: false, error: "هیچ پستی تیک نخورده است." };
  // "running" left over from a restart counts as a list that can be continued.
  if (!["searching", "preview", "running", "done"].includes(b.status) || !b.items.some((i) => !i.postId && !i.skip)) return { ok: false, error: "اول «پیش‌نمایش» را بزنید؛ خبر تازه‌ای برای ساختن در فهرست نیست." };
  backfilling = true;
  saveBackfill({ ...b, status: "running", startedAt: new Date().toISOString(), finishedAt: undefined, error: undefined });
  void (async () => {
    const channel = channelName(telegramState().channel);
    try {
      const runMode = backfillState().mode;
      for (const item of backfillState().items) {
        if (item.postId || item.skip) continue;
        const state = telegramState();
        // Made meanwhile by the bot (or an earlier run)?
        const already = findProcessed(state.processed, { username: channel }, item.id);
        let postId = already;
        let error: string | undefined;
        if (item.moveId) {
          postId = item.moveId;
          savePosts(getAllPosts().map((p) => (p.id === postId ? { ...p, categories: [MIDNIGHT_CATEGORY.slug], modified: new Date().toISOString() } : p)));
        } else if (!already) {
          try {
            const post = await buildPost({ id: item.id, date: Date.parse(item.date) / 1000, text: item.text, midnight: item.midnight, media: (title) => saveWebMedia(item, title) }, undefined, runMode === "draft");
            savePosts([post, ...getAllPosts()]);
            postId = post.id;
            const s2 = telegramState();
            saveState({
              processed: { ...s2.processed, [keyOf({ username: channel }, item.id)]: post.id },
              log: [{ at: new Date().toISOString(), postId: post.id, title: post.title, action: "created" as const }, ...s2.log].slice(0, 30),
            });
          } catch (e) {
            error = (e as Error).message;
          }
        }
        const cur = backfillState();
        saveBackfill({ ...cur, items: cur.items.map((i) => (i.id === item.id ? { ...i, postId, error, existed: !!already && !item.moveId } : i)) });
      }
      saveBackfill({ ...backfillState(), status: "done", finishedAt: new Date().toISOString() });
    } catch (e) {
      saveBackfill({ ...backfillState(), status: "done", finishedAt: new Date().toISOString(), error: (e as Error).message });
    } finally {
      backfilling = false;
    }
  })();
  return { ok: true };
}
