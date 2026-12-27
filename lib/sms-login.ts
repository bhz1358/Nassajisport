// Sign-in with a code sent by text message through Melipayamak's console API.
//
// In /etc/nassaji.env (deploy/sms-key.sh writes them):
//   MELIPAYAMAK_KEY      the console's API key
//   MELIPAYAMAK_BODY_ID  optional: a pattern with one variable (the code); without it
//                        Melipayamak's own one-time-code message is used
// The key is part of the address, so it is taken out of every message shown or stored.

import crypto from "node:crypto";
import { signValue } from "./auth";
import { tehranDay } from "./backup-plan.ts";
import { CODE_MS, countSms, DAY_LIMIT, readSmsAnswer, smsRefusal, TRIES, type SmsDay } from "./sms-code.ts";
import { NotConnected, postSms } from "./sms-post.ts";
import { readStore, writeStore } from "./store";

const key = () => (process.env.MELIPAYAMAK_KEY || "").trim();
const bodyId = () => Number(process.env.MELIPAYAMAK_BODY_ID) || 0;
const api = () => (process.env.MELIPAYAMAK_API || "https://console.melipayamak.com").replace(/\/$/, "");
const hide = (s: string) => (key() ? s.split(key()).join("***") : s);

type Login = { id: string; phone: string; hash: string; created: number; tries: number };
export type SmsState = {
  /** The admin's switch. */
  enabled: boolean;
  /** Most messages in one day, for the whole site. */
  limit: number;
  day: SmsDay;
  logins: Login[];
  last?: { at: string; ok: boolean; text: string };
};
const empty = (day: string): SmsDay => ({ day, total: 0, phones: {} });
export function smsState(): SmsState {
  const s = { enabled: true, limit: DAY_LIMIT, logins: [], day: empty(""), ...readStore<Partial<SmsState>>("sms-login", () => ({})) };
  const today = tehranDay(Date.now());
  return s.day.day === today ? s : { ...s, day: empty(today) };
}
export const saveSms = (patch: Partial<SmsState>) => writeStore("sms-login", { ...smsState(), ...patch });

export const hasSmsKey = () => !!key();
export const smsByPattern = () => bodyId() > 0;
export const smsUsable = () => hasSmsKey() && smsState().enabled;

const hashOf = (id: string, code: string) => crypto.createHash("sha256").update(signValue({ id, code })).digest("base64url");

/** Sends one code. */
async function send(phone: string): Promise<string> {
  const pattern = smsByPattern();
  const own = String(crypto.randomInt(100000, 1000000));
  const kind = pattern ? "shared" : "otp";
  let r: ReturnType<typeof readSmsAnswer>;
  let unsent = false;
  try {
    const res = await postSms(`${api()}/api/send/${kind}/${key()}`, pattern ? { bodyId: bodyId(), to: phone, args: [own] } : { to: phone });
    r = readSmsAnswer(kind, res.status, res.body);
  } catch (e) {
    unsent = e instanceof NotConnected;
    r = { error: `اتصال به ملی پیامک برقرار نشد (${(e as Error).message})` };
  }
  const text = hide("error" in r ? r.error : r.status);
  saveSms({ last: { at: new Date().toISOString(), ok: !("error" in r), text } });
  if ("error" in r) throw unsent ? new NotConnected(text) : new Error(text);
  return r.code ?? own;
}

export type SmsStart = { ok: true; id: string } | { ok: false; why: "wait" | "phone" | "day" | "failed"; wait?: number; text?: string };

/** Sends a code to the phone (09…); the returned id goes in the browser's cookie. */
export async function startSmsLogin(phone: string): Promise<SmsStart> {
  const s = smsState();
  const now = Date.now();
  const no = smsRefusal(s.day, phone, s.limit, now);
  if (no) return { ok: false, ...no };
  // Counted before sending, so requests at the same moment can't pass the limits together.
  saveSms({ day: countSms(s.day, phone, now) });
  let code: string;
  try {
    code = await send(phone);
  } catch (e) {
    if (e instanceof NotConnected) {
      // Nothing went out: the number may try again at once.
      const { day } = smsState();
      const phones = { ...day.phones };
      if (s.day.phones[phone]) phones[phone] = s.day.phones[phone];
      else delete phones[phone];
      saveSms({ day: { ...day, total: Math.max(0, day.total - 1), phones } });
    }
    return { ok: false, why: "failed", text: (e as Error).message };
  }
  const id = crypto.randomBytes(18).toString("base64url");
  // A new code replaces the phone's earlier one.
  const logins = smsState().logins.filter((l) => l.phone !== phone && Date.now() - l.created < CODE_MS);
  saveSms({ logins: [...logins, { id, phone, hash: hashOf(id, code), created: Date.now(), tries: 0 }] });
  return { ok: true, id };
}

/** Checks the typed code (digits only): the verified phone, or what is wrong. */
export function checkSmsCode(id: string, code: string): { phone: string } | { why: "expired" | "wrong" | "tries" } {
  const s = smsState();
  const l = s.logins.find((x) => x.id === id);
  if (!l || Date.now() - l.created > CODE_MS) return { why: "expired" };
  if (l.tries >= TRIES) return { why: "tries" };
  const good = crypto.timingSafeEqual(Buffer.from(hashOf(id, code)), Buffer.from(l.hash));
  // Used once: a right code can't sign in a second browser.
  saveSms({ logins: good ? s.logins.filter((x) => x !== l) : s.logins.map((x) => (x === l ? { ...l, tries: l.tries + 1 } : x)) });
  return good ? { phone: l.phone } : { why: l.tries + 1 >= TRIES ? "tries" : "wrong" };
}
