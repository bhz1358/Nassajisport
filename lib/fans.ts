// Fans who sign in to take part in the prediction contest (phone verified through the Bale or
// Telegram bot or a text message; the same number is always the same fan).

import crypto from "node:crypto";
import { cookies } from "next/headers";
import { readSigned, secureCookies, signValue } from "./auth";
import { readStore, writeStore } from "./store";

export type Fan = {
  id: string;
  /** 09xxxxxxxxx, verified by Bale, Telegram or a text message; never shown on the site. */
  phone: string;
  baleId?: number;
  /** The fan's private chat with the bot (reminders go there). */
  baleChat?: number;
  /** Telegram account and private chat with the login bot, when the fan signed in with Telegram. */
  tgId?: number;
  tgChat?: number;
  /** Has signed in with a code sent by text message. */
  sms?: boolean;
  /** Reminders in Bale; on unless the fan turned them off. */
  remind?: boolean;
  /** Display name in the contest tables (defaults to first + last name). */
  name: string;
  /** Registration (asked right after the first sign-in; required to take part). */
  firstName?: string;
  lastName?: string;
  registeredAt?: string;
  createdAt: string;
  lastLoginAt?: string;
  loginCount?: number;
  /** Has chosen a display name (asked once after the first sign-in). */
  named?: boolean;
  /** Profile photo (/uploads/fans/…webp). */
  avatar?: string;
  blocked?: boolean;
};

const COOKIE = "ns_fan";
const DAYS = 365;

export const getFans = () => readStore<Fan[]>("fans", () => []);
export const saveFans = (fans: Fan[]) => writeStore("fans", fans);

/** The fan with this phone, created on first sign-in with a placeholder name. */
export function fanForPhone(phone: string, baleId?: number, baleChat?: number, other?: { tgId?: number; tgChat?: number; sms?: boolean }): Fan {
  const fans = getFans();
  const ids = {
    ...(baleId ? { baleId } : {}),
    ...(baleChat ? { baleChat } : {}),
    ...(other?.tgId ? { tgId: other.tgId } : {}),
    ...(other?.tgChat ? { tgChat: other.tgChat } : {}),
    ...(other?.sms ? { sms: true } : {}),
  };
  const found = fans.find((f) => f.phone === phone);
  if (found) {
    const next = { ...found, ...ids };
    if (JSON.stringify(next) !== JSON.stringify(found)) saveFans(fans.map((f) => (f.id === found.id ? next : f)));
    return next;
  }
  const fan: Fan = { id: crypto.randomBytes(8).toString("hex"), phone, ...ids, name: `هوادار ${phone.slice(-4)}`, createdAt: new Date().toISOString() };
  saveFans([...fans, fan]);
  return fan;
}

/** Has filled in first and last name (needed for the contest and ratings). */
export const isRegistered = (f: Pick<Fan, "firstName" | "lastName">) => !!(f.firstName?.trim() && f.lastName?.trim());

/** How the fan has signed in. */
export const fanVia = (f: Fan) => [f.baleId || f.baleChat ? "بله" : "", f.tgId || f.tgChat ? "تلگرام" : "", f.sms ? "پیامک" : ""].filter(Boolean).join(" و ") || "—";

/** Checks a first or last name; the reason it can't be used, or undefined. */
export function personNameProblem(v: string, label: string): string | undefined {
  if (v.length < 2 || v.length > 30) return `${label} باید بین ۲ تا ۳۰ حرف باشد.`;
  if (!/^[\p{L}\p{M}\s‌'-]+$/u.test(v)) return `${label} فقط حرف باشد (بدون عدد، لینک یا نشانه).`;
}

export async function signInFan(fan: Fan) {
  saveFans(getFans().map((f) => (f.id === fan.id ? { ...f, lastLoginAt: new Date().toISOString(), loginCount: (f.loginCount ?? 0) + 1 } : f)));
  (await cookies()).set(COOKIE, signValue({ f: fan.id, exp: Date.now() + DAYS * 86_400_000 }), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
    maxAge: DAYS * 86_400,
  });
}

export async function signOutFan() {
  (await cookies()).delete(COOKIE);
}

/** The signed-in fan, or null (also for a blocked or deleted fan). */
export async function currentFan(): Promise<Fan | null> {
  const data = readSigned<{ f: string; exp: number }>((await cookies()).get(COOKIE)?.value);
  if (!data || Date.now() > data.exp) return null;
  const fan = getFans().find((f) => f.id === data.f);
  return fan && !fan.blocked ? fan : null;
}

/** Checks a display name; returns the reason it can't be used, or undefined. */
export function nameProblem(name: string, fanId: string): string | undefined {
  if (name.length < 2 || name.length > 20) return "نام نمایشی باید بین ۲ تا ۲۰ حرف باشد.";
  if (/[<>"'`]|https?:|www\.|@/i.test(name)) return "نام نمایشی نمی‌تواند لینک، آیدی یا این نشانه‌ها را داشته باشد.";
  if (/[\d۰-۹]{6,}/.test(name)) return "شماره تلفن یا عدد طولانی در نام نمایشی نگذارید.";
  const key = (s: string) => s.replace(/[\s‌_]+/g, "").replace(/ي/g, "ی").replace(/ك/g, "ک").toLowerCase();
  if (getFans().some((f) => f.id !== fanId && key(f.name) === key(name))) return "این نام را هوادار دیگری انتخاب کرده؛ نام دیگری بنویسید.";
}

/** Where the bot can reach the fan (in Bale a private chat's id is the user's id). */
export const fanChat = (f: Fan) => f.baleChat ?? f.baleId;
/** Where reminders reach the fan: Bale first, else Telegram. */
export const fanReach = (f: Fan): { via: "bale" | "telegram"; chat: number } | undefined => {
  const bale = fanChat(f);
  if (bale) return { via: "bale", chat: bale };
  const tg = f.tgChat ?? f.tgId;
  return tg ? { via: "telegram", chat: tg } : undefined;
};
