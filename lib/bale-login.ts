// Sign-in through the site's bot on the Bale messenger (free; Bale verified the phone when the
// account was made). The login page shows a 6-digit code and opens ble.ir/<bot>?start=<code>;
// in the bot the fan taps «ارسال شمارهٔ من» (a contact button that only sends their own
// number); the page, polling, then signs them in. Updates are read with getUpdates only while
// someone is on the login page, so the bot needs no webhook and no HTTPS.
//
// BALE_BOT_TOKEN (in /etc/nassaji.env) is the bot's token; BALE_API can point elsewhere (tests).

import crypto from "node:crypto";
import { fetchRetry, networkReason } from "./net-tuning";
import { normalizePhone } from "./predict-score.ts";
import { readStore, writeStore } from "./store";
import { getFans, saveFans } from "./fans";
import { registerBackupChat } from "./backup";

const token = () => (process.env.BALE_BOT_TOKEN || "").trim();
const api = () => (process.env.BALE_API || "https://tapi.bale.ai").replace(/\/$/, "");
export const hasBaleToken = () => !!token();
const hide = (s: string) => (token() ? s.split(token()).join("***") : s);

const LOGIN_MS = 10 * 60_000;

export type LoginStatus = "pending" | "bale" | "done" | "expired";
type Login = { id: string; code: string; created: number; status: LoginStatus; chatId?: number; phone?: string; baleId?: number };
/** One-time «back to the site» links sent in the bot after a sign-in (10 minutes). */
type Magic = { t: string; phone: string; baleId?: number; chatId?: number; exp: number };
type BaleState = { offset?: number; botUsername?: string; logins: Login[]; magic?: Magic[]; lastError?: string; lastPoll?: string; siteUrl?: string };

const state = () => readStore<BaleState>("bale", () => ({ logins: [] }));
const save = (patch: Partial<BaleState>) => writeStore("bale", { ...state(), ...patch });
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
    throw new Error(hide(`اتصال به بله برقرار نشد (${networkReason(e)}).`));
  }
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string };
  if (!data.ok) {
    // Writing to a fan who closed the bot is a 403 too.
    if (res.status === 403 && method === "sendMessage") throw new Error("هوادار ربات بله را بسته است.");
    if (res.status === 401 || res.status === 403) throw new Error("توکن بازوی بله درست نیست (BALE_BOT_TOKEN را بررسی کنید).");
    throw new Error(hide(`بله خطا داد: ${data.description ?? `HTTP ${res.status}`}`));
  }
  return data.result as T;
}

/** The bot's name and username (connection test). */
export async function baleBotInfo(): Promise<{ username: string; name: string }> {
  const me = await call<{ username?: string; first_name?: string }>("getMe");
  const username = (me.username ?? "").replace(/^@/, "");
  if (username) save({ botUsername: username });
  return { username, name: me.first_name ?? "" };
}

async function botUsername(): Promise<string | undefined> {
  if (process.env.BALE_BOT_USERNAME) return process.env.BALE_BOT_USERNAME.replace(/^@/, "");
  const known = state().botUsername;
  if (known) return known;
  try {
    return (await baleBotInfo()).username || undefined;
  } catch {
    return undefined;
  }
}

/** Starts a sign-in: a secret id (kept in the browser's cookie) and the code shown on the page. */
export async function startLogin(): Promise<{ id: string; code: string; link?: string }> {
  const s = state();
  const logins = live(s.logins);
  let code = "";
  do code = String(crypto.randomInt(100000, 1000000));
  while (logins.some((l) => l.code === code));
  const id = crypto.randomBytes(18).toString("base64url");
  save({ logins: [...logins, { id, code, created: Date.now(), status: "pending" }] });
  watchLogins();
  const user = await botUsername();
  return { id, code, link: user ? `https://ble.ir/${user}?start=${code}` : undefined };
}

const faDigits = (s: string) => s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g, (c) => String("٠١٢٣٤٥٦٧٨٩".indexOf(c)));

type Msg = {
  message_id: number;
  date: number;
  chat: { id: number; type?: string };
  from?: { id: number };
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
    "۲. دکمهٔ «ورود با بله» را بزنید؛ دوباره به همین‌جا برمی‌گردید.\n\n" +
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
  const fan = fans.find((f) => f.baleChat === chatId || (fromId !== undefined && f.baleId === fromId));
  if (!fan) return false;
  saveFans(fans.map((f) => (f.id === fan.id ? { ...f, remind: on, baleChat: chatId } : f)));
  return true;
}

/** A one-time link that signs in the browser that opens it (the in-app browser, too). */
function backLink(phone: string, baleId: number | undefined, chatId: number): string | undefined {
  const site = siteUrl();
  if (!site) return undefined;
  const t = crypto.randomBytes(24).toString("base64url");
  const now = Date.now();
  save({ magic: [...(state().magic ?? []).filter((x) => x.exp > now), { t, phone, baleId, chatId, exp: now + LOGIN_MS }] });
  return `${site}/predict/login/status/?t=${t}`;
}

/** Uses up a «back to the site» link; its phone and ids, or null when unknown or expired. */
export function redeemBaleLink(t: string): Magic | null {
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

async function handle(m: Msg, logins: Login[]): Promise<void> {
  if (m.chat.type && m.chat.type !== "private") return;
  if (Date.now() / 1000 - m.date > 30 * 60) return; // old message: whatever it was for is over
  const chatId = m.chat.id;
  // «پشتیبان 123456»: an admin registering this chat for the nightly backup.
  const backup = faDigits(m.text ?? "").trim().match(/^(?:\/backup|پشتیبان)\s+(\d{6})$/i);
  if (backup) {
    const r = registerBackupChat(chatId, backup[1]);
    return reply(
      chatId,
      r === "bad"
        ? "این کد درست نیست یا منقضی شده؛ در پنل سایت، بخش «پشتیبان در بله»، کد تازه بگیرید."
        : r === "known"
          ? "این گفت‌وگو قبلاً برای دریافت پشتیبان ثبت شده است."
          : "✅ ثبت شد. از امشب حدود ساعت ۳ بامداد، فایل پشتیبان داده‌های سایت همین‌جا فرستاده می‌شود.",
    );
  }
  const word = (m.text ?? "").trim().toLowerCase();
  if (STOP_WORDS.has(word) || ON_WORDS.has(word)) {
    const on = ON_WORDS.has(word);
    if (!setRemindByChat(chatId, m.from?.id, on)) return reply(chatId, "اول با «ورود با بله» در سایت نساجی اسپرت وارد مسابقهٔ پیش‌بینی شوید.");
    return reply(
      chatId,
      on ? "🔔 یادآوری‌ها روشن شد: پیش از بازی‌هایی که پیش‌بینی نکرده‌اید و بعد از پایان هر هفته پیام می‌گیرید." : "🔕 یادآوری‌ها خاموش شد. هر وقت خواستید «یادآوری» را بفرستید.",
      { remove_keyboard: true },
    );
  }

  if (m.contact) {
    const login = logins.find((l) => l.chatId === chatId && l.status === "bale");
    if (!login) return reply(chatId, how(), { remove_keyboard: true });
    if (m.contact.user_id !== undefined && m.from && m.contact.user_id !== m.from.id) {
      return reply(chatId, "فقط شمارهٔ خود همین حساب بله پذیرفته می‌شود؛ دکمهٔ «📱 ارسال شمارهٔ من» را در پایین صفحه بزنید.", CONTACT_KEYBOARD);
    }
    const phone = normalizePhone(m.contact.phone_number);
    if (!phone) return reply(chatId, "فعلاً فقط شماره‌های موبایل ایران پذیرفته می‌شود.", { remove_keyboard: true });
    login.status = "done";
    login.phone = phone;
    login.baleId = m.from?.id;
    login.chatId = chatId;
    await reply(chatId, "✅ شمارهٔ شما تأیید شد.", { remove_keyboard: true });
    const back = backLink(phone, m.from?.id, chatId);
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
  login.status = "bale";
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
export async function pollBale(always = false): Promise<void> {
  if (!token() || (!always && !live(state().logins).length)) return;
  if (polling) return polling;
  if (Date.now() - lastPoll < 1500) return;
  lastPoll = Date.now();
  polling = (async () => {
    try {
      const s = state();
      const updates = await call<{ update_id: number; message?: Msg }[]>("getUpdates", { offset: s.offset, timeout: 0, limit: 100 });
      const logins = live(s.logins);
      for (const u of updates) if (u.message) await handle(u.message, logins);
      const offset = updates.length ? Math.max(...updates.map((u) => u.update_id)) + 1 : s.offset;
      // Logins may have been added while this ran: keep them, with what this run changed.
      const changed = new Map(logins.map((l) => [l.id, l]));
      save({ offset, logins: live(state().logins).map((l) => changed.get(l.id) ?? l), lastError: undefined, lastPoll: new Date().toISOString() });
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
        await pollBale();
        await new Promise((r) => setTimeout(r, state().lastError ? 5000 : 1600));
      }
    } finally {
      watching = false;
    }
  })();
}

/** Where a sign-in is; once done, it is removed and its phone returned (once). */
export async function loginStatus(id: string): Promise<{ status: LoginStatus; phone?: string; baleId?: number; chatId?: number; error?: string }> {
  watchLogins(); // after a restart of the site, too
  if (!watching) await pollBale();
  const s = state();
  const login = s.logins.find((l) => l.id === id);
  if (!login || Date.now() - login.created > LOGIN_MS) return { status: "expired" };
  if (login.status === "done") {
    save({ logins: s.logins.filter((l) => l.id !== id) });
    return { status: "done", phone: login.phone, baleId: login.baleId, chatId: login.chatId };
  }
  return { status: login.status, error: s.lastError };
}

export const baleState = () => state();

/** The site's address as fans reach it (kept from sign-ins), for links in bot messages. */
export const siteUrl = () => (process.env.SITE_URL || state().siteUrl || "").replace(/\/$/, "");
export function rememberSiteUrl(url: string) {
  if (url && url !== state().siteUrl) save({ siteUrl: url });
}

/** Sends a file to a chat; throws when Bale refuses it. */
export async function sendBaleDocument(chatId: number, data: Buffer, filename: string, caption?: string): Promise<void> {
  const fd = new FormData();
  fd.set("chat_id", String(chatId));
  if (caption) fd.set("caption", caption);
  fd.set("document", new Blob([new Uint8Array(data)], { type: "application/gzip" }), filename);
  let res: Response;
  try {
    res = await fetchRetry(`${api()}/bot${token()}/sendDocument`, { method: "POST", body: fd, cache: "no-store", timeoutMs: 120_000 }, 2);
  } catch (e) {
    throw new Error(hide(`اتصال به بله برقرار نشد (${networkReason(e)}).`));
  }
  const out = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!out.ok) throw new Error(hide(`بله فایل را نپذیرفت: ${out.description ?? `HTTP ${res.status}`}`));
}

/** Sends a picture to a chat (shown in the chat, not as a file); throws when Bale refuses it. */
export async function sendBalePhoto(chatId: number, data: Buffer, filename: string, caption?: string): Promise<void> {
  const fd = new FormData();
  fd.set("chat_id", String(chatId));
  if (caption) fd.set("caption", caption);
  fd.set("photo", new Blob([new Uint8Array(data)], { type: "image/jpeg" }), filename);
  let res: Response;
  try {
    res = await fetchRetry(`${api()}/bot${token()}/sendPhoto`, { method: "POST", body: fd, cache: "no-store", timeoutMs: 120_000 }, 2);
  } catch (e) {
    throw new Error(hide(`اتصال به بله برقرار نشد (${networkReason(e)}).`));
  }
  const out = (await res.json().catch(() => ({}))) as { ok?: boolean; description?: string };
  if (!out.ok) throw new Error(hide(`بله عکس را نپذیرفت: ${out.description ?? `HTTP ${res.status}`}`));
}

/** Sends a message to a chat; throws when Bale refuses it. */
export async function sendBale(chatId: number, text: string): Promise<void> {
  await call("sendMessage", { chat_id: chatId, text });
}
