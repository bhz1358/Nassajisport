// Invitations to a voice room, sent to each fan where they signed up (Bale, Telegram or a text
// message). When a room opens they go by themselves to the admin's list or to everyone; the admin
// can also send them from the panel. They are sent in the background, a few at a time.

import { hasBaleToken, sendBale, siteUrl } from "./bale-login";
import { tehranDay } from "./backup-plan.ts";
import { fanChat, getFans, isRegistered, type Fan } from "./fans";
import { AUTO_PER_DAY, noInvite, onlyThisFan, planInvites, smsTitle, VIAS, type AutoDay, type Via } from "./invite-plan.ts";
import { hasSmsKey, sendPattern } from "./sms-login";
import { readStore, writeStore } from "./store";
import { hasTelegramLogin, sendTelegram } from "./telegram-login";
import { letIn, openRoom, limitOf } from "./voice";
import { faNum } from "./format";
import { VOICE_NAME, type VoiceRoom } from "./voice-rules";

type Counts = Record<Via, number>;
export type RoomInvites = {
  room: string;
  title: string;
  at: string;
  /** Everyone who was written to or is waiting: nobody is invited to a room twice. */
  invited: string[];
  queue: Record<Via, string[]>;
  sent: Counts;
  failed: Counts;
  /** The last trouble of a channel. */
  errors: Partial<Record<Via, string>>;
};
/** Who gets an invitation as soon as a room opens. */
export type AutoMode = "list" | "all" | "off";
type Data = { auto: AutoMode; list: string[]; /** Melipayamak's number of the invitation's approved text. */ smsBody?: number; rooms: RoomInvites[]; day?: AutoDay };

export const getInvites = () => readStore<Data>("voice-invites", () => ({ auto: "list", list: [], rooms: [] }));
export const saveInvites = (patch: Partial<Data>) => writeStore("voice-invites", { ...getInvites(), ...patch });
const patchRoom = (room: string, f: (r: RoomInvites) => Partial<RoomInvites>) => saveInvites({ rooms: getInvites().rooms.map((r) => (r.room === room ? { ...r, ...f(r) } : r)) });

/** The channels an invitation can go through now. */
export const inviteChannels = (): Record<Via, boolean> => ({ bale: hasBaleToken(), telegram: hasTelegramLogin(), sms: hasSmsKey() && !!getInvites().smsBody });
export const waitingInvites = (r: RoomInvites) => VIAS.reduce((n, v) => n + r.queue[v].length, 0);

/**
 * Queues a room's invitations; how many. `auto`: not sent by the admin (the room opened, or its host
 * invites), so the daily limit holds. `sms`: false when it must not cost the admin's credit.
 */
export function inviteToRoom(room: VoiceRoom, wanted: "all" | string[], auto = false, sms = true): number {
  // They may come in even when no message reaches them: the host can give them the link.
  letIn(room.id, wanted === "all" ? getFans().filter((f) => isRegistered(f) && !f.blocked).map((f) => f.id) : wanted);
  const d = getInvites();
  const zero = (): Counts => ({ bale: 0, telegram: 0, sms: 0 });
  const old = d.rooms.find((r) => r.room === room.id) ?? { room: room.id, title: room.title, at: new Date().toISOString(), invited: [], queue: { bale: [], telegram: [], sms: [] }, sent: zero(), failed: zero(), errors: {} };
  const today = tehranDay(Date.now());
  const day: AutoDay = d.day?.day === today ? d.day : { day: today, n: {} };
  const plan = planInvites(getFans(), wanted, { can: sms ? inviteChannels() : { ...inviteChannels(), sms: false }, host: room.host, invited: old.invited, ...(auto ? { auto: day } : {}) });
  const ids = VIAS.flatMap((v) => plan[v]);
  if (!ids.length) return 0;
  const next: RoomInvites = {
    ...old,
    invited: [...old.invited, ...ids],
    queue: { bale: [...old.queue.bale, ...plan.bale], telegram: [...old.queue.telegram, ...plan.telegram], sms: [...old.queue.sms, ...plan.sms] },
    errors: {},
  };
  saveInvites({
    rooms: [next, ...d.rooms.filter((r) => r.room !== room.id)].slice(0, 30),
    ...(auto ? { day: { day: today, n: { ...day.n, ...Object.fromEntries(ids.map((id) => [id, (day.n[id] ?? 0) + 1])) } } } : {}),
  });
  void flushInvites();
  return ids.length;
}

/** A room has just opened. One for invited fans only isn't offered to everyone: its host invites. */
export function inviteOnOpen(id: string) {
  const { auto, list } = getInvites();
  const room = openRoom(id);
  if (room && auto !== "off" && !(room.key && auto === "all")) inviteToRoom(room, auto === "all" ? "all" : list, true);
}

/** The admin (signed in to the panel in the same browser), or the room's own host with the admin's permission. */
export type Inviter = "admin" | "host";
const SHOWN = 60;
const plain = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[\s\u200c]+/g, " ").trim().toLowerCase();

/** The fans who can still be invited to the room, by their public names; `total` counts all of them. */
export function inviteChoices(room: VoiceRoom, by: Inviter, q: string) {
  // Text messages cost credit: those are sent only from the panel, which shows how many.
  const can = { ...inviteChannels(), sms: false };
  const d = getInvites();
  const invited = new Set(d.rooms.find((r) => r.room === room.id)?.invited ?? []);
  const day = d.day?.day === tehranDay(Date.now()) ? d.day : undefined;
  const free = getFans().filter((f) => f.id !== room.host && !invited.has(f.id) && !noInvite(f, can) && (by === "admin" || (day?.n[f.id] ?? 0) < AUTO_PER_DAY));
  const found = free.filter((f) => plain(f.name).includes(plain(q))).sort((a, b) => a.name.localeCompare(b.name, "fa"));
  return { fans: found.slice(0, SHOWN).map((f) => ({ id: f.id, name: f.name, avatar: f.avatar })), more: Math.max(0, found.length - SHOWN), total: free.length, invited: invited.size };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Taken off the queue together before sending: a restart can lose these, but never sends twice. */
const BATCH = 10;
const GIVE_UP = 5;

async function sendOne(via: Via, f: Fan, room: VoiceRoom, host: string) {
  if (via === "sms") return sendPattern(f.phone, getInvites().smsBody ?? 0, [smsTitle(room.title)]);
  const text =
    `🎙 اتاق صوتی «${room.title}» در ${VOICE_NAME} باز شد!\n\n${room.about ? `موضوع بحث: ${room.about}\n\n` : ""}مدیر اتاق: ${host}\nبیایید گوش بدهید یا دست بلند کنید و حرف بزنید:\n${siteUrl()}/rooms/${room.id}/` +
    "\n\nبرای خاموش کردن این پیام‌ها «توقف» را بفرستید.";
  await (via === "bale" ? sendBale(fanChat(f)!, text) : sendTelegram((f.tgChat ?? f.tgId)!, text));
}

/** One channel's queue of one room, until it is empty, the room closes or the channel is down. */
async function drain(id: string, via: Via) {
  let bad = 0;
  for (;;) {
    const r = getInvites().rooms.find((x) => x.room === id);
    const ids = r?.queue[via].slice(0, BATCH) ?? [];
    if (!ids.length) return;
    const room = openRoom(id);
    if (!room) return patchRoom(id, (x) => ({ queue: { ...x.queue, [via]: [] } }));
    patchRoom(id, (x) => ({ queue: { ...x.queue, [via]: x.queue[via].filter((f) => !ids.includes(f)) } }));
    const fans = new Map(getFans().map((f) => [f.id, f]));
    const host = fans.get(room.host)?.name ?? "";
    const got = new Set<string>();
    let failed = 0;
    let error = "";
    for (const fan of ids) {
      const f = fans.get(fan);
      if (!f || f.blocked || f.remind === false) continue;
      try {
        await sendOne(via, f, room, host);
        got.add(fan);
        bad = 0;
      } catch (e) {
        failed++;
        error = (e as Error).message;
        bad = onlyThisFan(error) ? 0 : bad + 1;
        if (bad >= GIVE_UP) break;
      }
      await sleep(80);
    }
    const stop = bad >= GIVE_UP;
    patchRoom(id, (x) => ({
      sent: { ...x.sent, [via]: x.sent[via] + got.size },
      // Down (no credit, no connection…): the rest isn't tried, and can be invited again by hand.
      failed: { ...x.failed, [via]: x.failed[via] + failed + (stop ? x.queue[via].length + ids.length - got.size - failed : 0) },
      ...(stop ? { queue: { ...x.queue, [via]: [] }, invited: x.invited.filter((f) => !x.queue[via].includes(f) && (got.has(f) || !ids.includes(f))) } : {}),
      ...(error ? { errors: { ...x.errors, [via]: error } } : {}),
    }));
    if (stop) return;
  }
}

/** Sends what is waiting; also run every minute, so a restart of the site doesn't lose the rest. */
export async function flushInvites(): Promise<void> {
  const g = globalThis as { __nsInvites?: Set<string> };
  const running = (g.__nsInvites ??= new Set());
  await Promise.all(
    getInvites().rooms.flatMap((r) =>
      VIAS.filter((v) => r.queue[v].length && !running.has(`${r.room}|${v}`)).map(async (v) => {
        const key = `${r.room}|${v}`;
        running.add(key);
        try {
          await drain(r.room, v);
        } catch (e) {
          console.error("room invites:", (e as Error).message);
        } finally {
          running.delete(key);
        }
      }),
    ),
  );
}

/** Tells a fan the admin's answer to their request, where a bot can reach them. */
export async function tellHostAnswer(f: Fan, yes: boolean): Promise<void> {
  const { max, minutes } = limitOf(f.id);
  const text = yes
    ? `✅ مدیر سایت اجازهٔ ساختن اتاق در ${VOICE_NAME} را به شما داد.\nظرفیت: ${max ? `${faNum(max)} هوادار` : "نامحدود"} · زمان: ${minutes ? `${faNum(minutes)} دقیقه` : "نامحدود"}\n\nاز اینجا اتاقتان را بسازید:\n${siteUrl()}/rooms/`
    : `درخواست شما برای ساختن اتاق در ${VOICE_NAME} این بار پذیرفته نشد. همچنان می‌توانید در اتاق‌های دیگر گوش بدهید و حرف بزنید:\n${siteUrl()}/rooms/`;
  const tg = f.tgChat ?? f.tgId;
  if (hasBaleToken() && fanChat(f)) await sendBale(fanChat(f)!, text);
  else if (hasTelegramLogin() && tg) await sendTelegram(tg, text);
}
