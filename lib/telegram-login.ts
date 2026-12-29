// Sign-in through a Telegram bot, the same way as with Bale (lib/bale-login.ts): the login page
// shows a 6-digit code and opens t.me/<bot>?start=<code>; in the bot the fan taps «ارسال شمارهٔ
// من» (a contact button that only sends their own number); the page, polling, signs them in. A fan
// with the same number in Bale and Telegram has one account.
//
// TELEGRAM_LOGIN_BOT_TOKEN (in /etc/nassaji.env) is the bot's token. It must be a different bot
// from the channel bot (TELEGRAM_BOT_TOKEN): that one reads only channel posts. TELEGRAM_API can
// point at a relay when api.telegram.org can't be reached from the server.

import crypto from "node:crypto";
import { fetchRetry, networkReason } from "./net-tuning";
import { normalizePhone } from "./predict-score.ts";
import { readStore, writeStore } from "./store";
import { getFans, saveFans } from "./fans";
import { siteUrl } from "./bale-login";
import { linkRecipient } from "./owner-chat";
import { postForm } from "./upload-form.ts";

const token = () => (process.env.TELEGRAM_LOGIN_BOT_TOKEN || "").trim();
const api = () => (process.env.TELEGRAM_API || "https://api.telegram.org").replace(/\/$/, "");
const web = () => (process.env.TELEGRAM_WEB || "https://t.me").replace(/\/$/, "");
export const hasTelegramLogin = () => !!token();
/**
 * The «ورود با تلگرام» button is shown only while the server actually reaches Telegram (checked
 * every 5 minutes by the scheduler): from Iran it often can't without a relay (TELEGRAM_API).
 */
export const telegramLoginUsable = () => {
  if (!token()) return false;
  const s = state();
  return !!s.lastOk && !s.lastError;
};
const hide = (s: string) => (token() ? s.split(token()).join("***") : s);

const LOGIN_MS = 10 * 60_000;

export type TgLoginStatus = "pending" | "telegram" | "done" | "expired";
type Login = { id: string; code: string; created: number; status: TgLoginStatus; chatId?: number; phone?: string; tgId?: number };
/** One-time «back to the site» links sent in the bot after a sign-in (10 minutes). */
type Magic = { t: string; phone: string; tgId?: number; chatId?: number; exp: number };
type TgState = { offset?: number; botUsername?: string; logins: Login[]; magic?: Magic[]; lastError?: string; lastPoll?: string; lastOk?: string };

const state = () => readStore<TgState>("telegram-login", () => ({ logins: [] }));
const save = (patch: Partial<TgState>) => writeStore("telegram-login", { ...state(), ...patch });
const live = (logins: Login[]) => logins.filter((l) => Date.now() - l.created < LOGIN_MS && l.status !== "expired");

async function call<T>(method: string, params: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetchRetry(`${api()}/bot${token()}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
      cache: "no-store",
      timeoutMs: 15_000,
    }, 2);
  } catch (e) {
    throw new Error(hide(`اتصال به تلگرام برقرار نشد (${networkReason(e)}).`));
  }
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!data.ok) {
    if (res.status === 401 || res.status === 404) throw new Error("توکن ربات تلگرام درست نیست (TELEGRAM_LOGIN_BOT_TOKEN را بررسی کنید).");
    if (res.status === 409) throw new Error("این ربات وبهوک دارد یا جای دیگری پیام‌هایش را می‌خواند؛ برای ورود یک ربات جدا بسازید.");
    throw new Error(hide(`تلگرام خطا داد: ${data.description ?? `HTTP ${res.status}`}`));
  }
  return data.result as T;
}

/** The bot's name and username (connection test). */
export async function telegramLoginBotInfo(): Promise<{ username: string; name: string }> {
  let me: { username?: string; first_name?: string };
  try {
    me = await call<{ username?: string; first_name?: string }>("getMe");
  } catch (e) {
    save({ lastError: (e as Error).message, lastPoll: new Date().toISOString() });
    throw e;
  }
  const username = (me.username ?? "").replace(/^@/, "");
  save({ ...(username ? { botUsername: username } : {}), lastError: undefined, lastOk: new Date().toISOString() });
  return { username, name: me.first_name ?? "" };
}

async function botUsername(): Promise<string | undefined> {
  if (process.env.TELEGRAM_LOGIN_BOT_USERNAME) return process.env.TELEGRAM_LOGIN_BOT_USERNAME.replace(/^@/, "");
  const known = state().botUsername;
  if (known) return known;
  try {
    return (await telegramLoginBotInfo()).username || undefined;
  } catch {
    return undefined;
  }
}

/** Starts a sign-in: a secret id (kept in the browser's cookie) and the code shown on the page. */
export async function startTelegramLogin(): Promise<{ id: string; code: string; link?: string; app?: string; bot?: string }> {
  const logins = live(state().logins);
  let code = "";
  do code = String(crypto.randomInt(100000, 1000000));
  while (logins.some((l) => l.code === code));
  const id = crypto.randomBytes(18).toString("base64url");
  save({ logins: [...logins, { id, code, created: Date.now(), status: "pending" }] });
  watchLogins();
  const user = await botUsername();
  if (!user) return { id, code };
  // tg:// opens the Telegram app itself (t.me is filtered in Iran); t.me is the fallback.
  return { id, code, bot: user, app: `tg://resolve?domain=${user}&start=${code}`, link: `${web()}/${user}?start=${code}` };
}

const faDigits = (s: string) => s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));

type Msg = {
  date: number;
  chat: { id: number; type?: string };
  from?: { id: number; is_bot?: boolean; username?: string };
  text?: string;
  contact?: { phone_number: string; user_id?: number };
};

// The one button the fan needs: big, kept open, with a hint in the typing field.
const CONTACT_KEYBOARD = {
  keyboard: [[{ text: "📱 ارسال شمارهٔ من", request_contact: true }]],
  resize_keyboard: true,
  one_time_keyboard: true,
  is_persistent: true,
  input_field_placeholder: "👇 دکمهٔ «ارسال شمارهٔ من» را بزنید",
};
/** What the bot says when it needs the fan's number: one step, plainly. */
const ASK_NUMBER =
  "✅ تقریباً تمام شد!\n\n" +
  "👇 فقط دکمهٔ «📱 ارسال شمارهٔ من» را در پایین همین صفحه بزنید.\n" +
  "بعد اگر پرسید، «OK» یا «تأیید» را بزنید.\n\n" +
  "دکمه را نمی‌بینید؟ روی علامت ⌨️ (چهار مربع کوچک) کنار جای نوشتن پیام بزنید.\n\n" +
  "🔒 شمارهٔ شما در سایت به کسی نشان داده نمی‌شود.";
/** For someone who opens the bot without coming from the site: what it is and where to start. */
const how = () => {
  const site = siteUrl();
  return (
    "سلام! 👋 به ربات «نساجی اسپرت» خوش آمدید.\n\n" +
    "این ربات برای ثبت‌نام در سایت نساجی اسپرت است: شرکت در مسابقهٔ پیش‌بینی بازی‌ها، نمره دادن به بازیکنان و جایزه برای برترین‌ها. 🏆\n\n" +
    "برای شروع:\n" +
    `۱. صفحهٔ ورود سایت را باز کنید${site ? `:\n${site}/predict/login/` : "."}\n` +
    "۲. دکمهٔ «ورود با تلگرام» را بزنید؛ دوباره به همین‌جا برمی‌گردید.\n\n" +
    "یادآوری‌ها: «توقف» برای خاموش کردن، «یادآوری» برای روشن کردن."
  );
};
/** The first message after the fan comes from the site: welcome, why they're here, what to do. */
const WELCOME =
  "سلام! 👋 به ربات «نساجی اسپرت» خوش آمدید.\n\n" +
  "شما برای ثبت‌نام در سایت نساجی اسپرت و شرکت در مسابقهٔ پیش‌بینی آمده‌اید. فقط ۲ قدم مانده:\n\n" +
  "۱️⃣ دکمهٔ «📱 ارسال شمارهٔ من» را در پایین همین صفحه بزنید و «OK» را تأیید کنید.\n" +
  "۲️⃣ دکمهٔ «↩️ بازگشت به سایت» را بزنید و نام و نام خانوادگی‌تان را بنویسید.\n\n" +
  "تمام! 🎉 بعد می‌توانید نتیجهٔ بازی‌ها را پیش‌بینی کنید.\n\n" +
  "دکمه را نمی‌بینید؟ روی علامت ⌨️ (چهار مربع کوچک) کنار جای نوشتن پیام بزنید.\n" +
  "🔒 شمارهٔ شما فقط برای ثبت‌نام است و در سایت به کسی نشان داده نمی‌شود.\n" +
  "⚠️ اگر خودتان همین الان از سایت نیامده‌اید و کسی این لینک را برایتان فرستاده، شماره را نفرستید؛ او با حساب شما وارد می‌شود.";
const STOP_WORDS = new Set(["توقف", "/stop", "stop", "خاموش", "لغو"]);
const ON_WORDS = new Set(["یادآوری", "/remind", "روشن"]);

/** Turns a fan's reminders on or off from the bot; false when this chat isn't a fan's. */
function setRemindByChat(chatId: number, fromId: number | undefined, on: boolean): boolean {
  const fans = getFans();
  const fan = fans.find((f) => f.tgChat === chatId || (fromId !== undefined && f.tgId === fromId));
  if (!fan) return false;
  saveFans(fans.map((f) => (f.id === fan.id ? { ...f, remind: on, tgChat: chatId } : f)));
  return true;
}

/** A one-time link that signs in the browser that opens it (the in-app browser, too). */
function backLink(phone: string, tgId: number, chatId: number): string | undefined {
  const site = siteUrl();
  if (!site) return undefined;
  const t = crypto.randomBytes(24).toString("base64url");
  const now = Date.now();
  save({ magic: [...(state().magic ?? []).filter((x) => x.exp > now), { t, phone, tgId, chatId, exp: now + LOGIN_MS }] });
  return `${site}/predict/login/telegram/?t=${t}`;
}

/** Uses up a «back to the site» link; its phone and ids, or null when unknown or expired. */
export function redeemTelegramLink(t: string): Magic | null {
  const all = state().magic ?? [];
  const m = all.find((x) => x.t.length === t.length && crypto.timingSafeEqual(Buffer.from(x.t), Buffer.from(t)));
  save({ magic: all.filter((x) => x !== m && x.exp > Date.now()) });
  return m && m.exp > Date.now() ? m : null;
}

// Wrong codes typed in the bot: 5 per chat per 10 minutes.
const wrong = new Map<number, { n: number; until: number }>();

async function reply(chatId: number, text: string, markup?: object) {
  await call("sendMessage", { chat_id: chatId, text, ...(markup ? { reply_markup: markup } : {}) }).catch(() => undefined);
}

type Press = { id: string; from: { id: number }; data?: string; message?: { message_id: number; chat: { id: number }; text?: string } };
/** A button under one of the bot's messages. */
async function handlePress(q: Press): Promise<void> {
  // Loaded here: that module writes to fans through this one.
  const { answerRoomAsk } = await import("./room-asks");
  const chatId = q.message?.chat.id;
  const res = q.data && chatId !== undefined ? answerRoomAsk(q.data, q.from.id, chatId) : undefined;
  // Too late for Telegram's own short message is no trouble: the edited text says it as well.
  await call("answerCallbackQuery", { callback_query_id: q.id, ...(res ? { text: res.text } : {}) }).catch(() => undefined);
  if (res?.done && q.message) await call("editMessageText", { chat_id: chatId, message_id: q.message.message_id, text: `${q.message.text ?? ""}\n\n${res.text}` }).catch(() => undefined);
}

async function handle(m: Msg, logins: Login[]): Promise<void> {
  if (m.chat.type && m.chat.type !== "private") return;
  if (Date.now() / 1000 - m.date > 30 * 60) return;
  const chatId = m.chat.id;
  const word = (m.text ?? "").trim().toLowerCase();
  if (linkRecipient(m.from?.username, chatId)) {
    await reply(chatId, "✅ این گفت‌وگو ثبت شد. از این به بعد هر گزارش تازهٔ «خبرنگار هوادار» با مشخصات فرستنده همین‌جا به شما خبر داده می‌شود.");
    if (!m.contact && !/\d{6}/.test(faDigits(word))) return;
  }
  if (STOP_WORDS.has(word) || ON_WORDS.has(word)) {
    const on = ON_WORDS.has(word);
    if (!setRemindByChat(chatId, m.from?.id, on)) return reply(chatId, "اول با «ورود با تلگرام» در سایت نساجی اسپرت وارد شوید.");
    return reply(
      chatId,
      on ? "🔔 یادآوری‌ها روشن شد: پیش از بازی‌هایی که پیش‌بینی نکرده‌اید و بعد از پایان هر هفته پیام می‌گیرید." : "🔕 یادآوری‌ها خاموش شد. هر وقت خواستید «یادآوری» را بفرستید.",
      { remove_keyboard: true },
    );
  }

  if (m.contact) {
    const login = logins.find((l) => l.chatId === chatId && l.status === "telegram");
    if (!login) return reply(chatId, how(), { remove_keyboard: true });
    // Telegram fills user_id only for the sender's own contact card; a forwarded contact is refused.
    if (!m.from || m.contact.user_id !== m.from.id) {
      return reply(chatId, "فقط شمارهٔ خود همین حساب تلگرام پذیرفته می‌شود؛ دکمهٔ «📱 ارسال شمارهٔ من» را در پایین صفحه بزنید.", CONTACT_KEYBOARD);
    }
    const phone = normalizePhone(m.contact.phone_number);
    if (!phone) return reply(chatId, "فعلاً فقط شماره‌های موبایل ایران (۰۹…) پذیرفته می‌شود.", { remove_keyboard: true });
    login.status = "done";
    login.phone = phone;
    login.tgId = m.from.id;
    await reply(chatId, "✅ شمارهٔ شما تأیید شد.", { remove_keyboard: true });
    const back = backLink(phone, m.from.id, chatId);
    return reply(
      chatId,
      back ? "برای ورود به سایت دکمهٔ زیر را بزنید (یا به صفحهٔ سایت برگردید؛ خودکار وارد شده‌اید)." : "به صفحهٔ سایت برگردید؛ خودکار وارد شده‌اید.",
      back ? { inline_keyboard: [[{ text: "↩️ بازگشت به سایت نساجی اسپرت", url: back }]] } : undefined,
    );
  }

  const text = faDigits(m.text ?? "").trim();
  const code = text.match(/^\/start\s+(\d{6})$/)?.[1] ?? text.match(/^(\d{6})$/)?.[1];
  if (!code) {
    // Waiting for this chat's number: show the button again instead of the general help.
    const waiting = logins.some((l) => l.chatId === chatId && l.status !== "done" && l.status !== "pending");
    return waiting ? reply(chatId, ASK_NUMBER, CONTACT_KEYBOARD) : reply(chatId, how());
  }
  const w = wrong.get(chatId);
  if (w && w.n >= 5 && Date.now() < w.until) return reply(chatId, "چند بار کد اشتباه فرستادید؛ ۱۰ دقیقهٔ دیگر دوباره امتحان کنید.");
  const login = logins.find((l) => l.code === code && l.status === "pending");
  if (!login) {
    const fresh = !w || Date.now() > w.until;
    wrong.set(chatId, { n: fresh ? 1 : w.n + 1, until: Date.now() + LOGIN_MS });
    return reply(chatId, "این کد درست نیست یا منقضی شده؛ صفحهٔ ورود سایت را دوباره باز کنید و کد تازه را بفرستید.");
  }
  login.status = "telegram";
  login.chatId = chatId;
  return reply(
    chatId,
    WELCOME,
    CONTACT_KEYBOARD,
  );
}

let polling: Promise<void> | null = null;
let lastPoll = 0;

/**
 * Reads the bot's new messages (at most every 1.5 s, one reader at a time): while someone is
 * signing in, or when `always` (the scheduler, for «توقف» and other commands).
 */
export async function pollTelegramLogin(always = false): Promise<void> {
  if (!token() || (!always && !live(state().logins).length)) return;
  if (polling) return polling;
  if (Date.now() - lastPoll < 1500) return;
  lastPoll = Date.now();
  polling = (async () => {
    try {
      const s = state();
      const updates = await call<{ update_id: number; message?: Msg; callback_query?: Press }[]>("getUpdates", { offset: s.offset, timeout: 0, limit: 100, allowed_updates: ["message", "callback_query"] });
      const logins = live(s.logins);
      for (const u of updates) {
        if (u.message) await handle(u.message, logins);
        if (u.callback_query) await handlePress(u.callback_query);
      }
      const offset = updates.length ? Math.max(...updates.map((u) => u.update_id)) + 1 : s.offset;
      const changed = new Map(logins.map((l) => [l.id, l]));
      save({ offset, logins: live(state().logins).map((l) => changed.get(l.id) ?? l), lastError: undefined, lastPoll: new Date().toISOString(), lastOk: new Date().toISOString() });
    } catch (e) {
      save({ lastError: (e as Error).message, lastPoll: new Date().toISOString() });
    } finally {
      polling = null;
    }
  })();
  return polling;
}

let watching = false;
/**
 * While a sign-in is open, the server itself reads the bot's messages every ~2 s. The login page
 * can't be relied on for that: phones pause it as soon as the messenger app opens.
 */
function watchLogins() {
  if (watching || !token()) return;
  watching = true;
  void (async () => {
    try {
      while (live(state().logins).some((l) => l.status !== "done")) {
        await pollTelegramLogin();
        await new Promise((r) => setTimeout(r, state().lastError ? 5000 : 1600));
      }
    } finally {
      watching = false;
    }
  })();
}

let watchingAsks = false;
/** While a request to open voice rooms waits for its button, the bot is read every few seconds. */
export async function watchRoomAsks(): Promise<void> {
  if (watchingAsks || !token()) return;
  watchingAsks = true;
  try {
    const { asksWaiting } = await import("./room-asks");
    while (asksWaiting()) {
      await pollTelegramLogin(true);
      await new Promise((r) => setTimeout(r, state().lastError ? 30_000 : 4000));
    }
  } finally {
    watchingAsks = false;
  }
}

/** Where a sign-in is; once done, it is removed and its phone returned (once). */
export async function telegramLoginStatus(id: string): Promise<{ status: TgLoginStatus; phone?: string; tgId?: number; chatId?: number; error?: string }> {
  watchLogins(); // after a restart of the site, too
  if (!watching) await pollTelegramLogin();
  const s = state();
  const login = s.logins.find((l) => l.id === id);
  if (!login || Date.now() - login.created > LOGIN_MS) return { status: "expired" };
  if (login.status === "done") {
    save({ logins: s.logins.filter((l) => l.id !== id) });
    return { status: "done", phone: login.phone, tgId: login.tgId, chatId: login.chatId };
  }
  return { status: login.status, error: s.lastError };
}

export const telegramLoginState = () => state();

/** Sends a message to a fan's chat with the bot; throws when Telegram refuses it. */
export async function sendTelegram(chatId: number, text: string, markup?: object): Promise<void> {
  await call("sendMessage", { chat_id: chatId, text, ...(markup ? { reply_markup: markup } : {}) });
}

/** Sends a picture to a chat (shown in the chat); throws when Telegram refuses it. */
export async function sendTelegramPhoto(chatId: number, data: Buffer, filename: string, caption?: string): Promise<void> {
  const fd = new FormData();
  fd.set("chat_id", String(chatId));
  if (caption) fd.set("caption", caption);
  fd.set("photo", new Blob([new Uint8Array(data)], { type: "image/jpeg" }), filename);
  let res: Response;
  try {
    res = await fetchRetry(`${api()}/bot${token()}/sendPhoto`, { method: "POST", body: fd, cache: "no-store", timeoutMs: 120_000 }, 2);
  } catch (e) {
    throw new Error(hide(`اتصال به تلگرام برقرار نشد (${networkReason(e)}).`));
  }
  const out = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!out.ok) throw new Error(hide(`تلگرام عکس را نپذیرفت: ${out.description ?? `HTTP ${res.status}`}`));
}

export type TgFile = { kind: "photo" | "video"; name: string } & ({ data: Buffer } | { fileId: string });
type SentMessage = {
  photo?: { file_id: string; file_unique_id: string; width: number }[];
  video?: { file_id: string; file_unique_id: string };
  animation?: { file_id: string; file_unique_id: string };
  document?: { file_id: string; file_unique_id: string };
};

/**
 * Sends photos and videos as one message (an album when several) with a caption. Returns each
 * file's Telegram ids, in the same order, so it needn't be uploaded again for the next person.
 */
export async function sendTelegramFiles(chatId: number, files: TgFile[], caption: string): Promise<{ fileId: string; uid: string }[]> {
  const fd = new FormData();
  fd.set("chat_id", String(chatId));
  const ref = (f: TgFile, i: number) => {
    if ("fileId" in f) return f.fileId;
    fd.set(`f${i}`, new Blob([new Uint8Array(f.data)], { type: f.kind === "photo" ? "image/jpeg" : "video/mp4" }), f.name);
    return `attach://f${i}`;
  };
  let method = "sendMediaGroup";
  if (files.length === 1) {
    method = files[0].kind === "photo" ? "sendPhoto" : "sendVideo";
    fd.set(files[0].kind, ref(files[0], 0));
    fd.set("caption", caption);
    if (files[0].kind === "video") fd.set("supports_streaming", "true");
  } else {
    fd.set("media", JSON.stringify(files.map((f, i) => ({ type: f.kind, media: ref(f, i), ...(i === 0 ? { caption } : {}), ...(f.kind === "video" ? { supports_streaming: true } : {}) }))));
  }
  let res: { status: number; body: string };
  try {
    // One try: a second upload of the same album could arrive twice. The queue tries again later.
    res = await postForm(`${api()}/bot${token()}/${method}`, fd);
  } catch (e) {
    throw new Error(hide(`فرستادن عکس و ویدیو به تلگرام انجام نشد (${networkReason(e)}).`));
  }
  let out: { ok?: boolean; result?: SentMessage | SentMessage[]; description?: string } = {};
  try {
    out = JSON.parse(res.body);
  } catch {
    /* an error page, not Telegram's answer */
  }
  if (!out.ok) throw new Error(hide(`تلگرام فایل را نپذیرفت: ${out.description ?? `HTTP ${res.status}`}`));
  return [out.result!].flat().map((m) => {
    const f = m.video ?? m.animation ?? m.document ?? [...(m.photo ?? [])].sort((a, b) => b.width - a.width)[0];
    return { fileId: f?.file_id ?? "", uid: f?.file_unique_id ?? "" };
  });
}
