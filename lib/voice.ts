import crypto from "node:crypto";
import { getFans, type Fan } from "./fans";
import { readStore, writeStore } from "./store";
import type { ChatEvent, RoomTime } from "./voice-limits";
import {
  aboutProblem, closeReason, joinClaims, liveToken, LIMIT, MAX_ROOMS, MAX_SPEAKERS, permissionOf, roleIn, titleProblem,
  type Role, type VoiceReport, type VoiceRoom, mayEnter, castVote, endOf, shownOf, type Limit, type Vote } from "./voice-rules";

// Voice rooms: who may open one, the open rooms and the reports are in the store "voice"; the
// people in a room are asked from the LiveKit server on this machine (deploy/voice.sh).

type Data = {
  off?: boolean;
  /** Every registered fan may open a room; otherwise only `hosts`. */
  everyone?: boolean;
  hosts: string[];
  /** How many fans and how many minutes a host's rooms may have; what isn't there is `std`'s, then LIMIT's. */
  limits?: Record<string, Partial<Limit>>;
  std?: Partial<Limit>;
  /** Fans who asked to be allowed to open rooms. */
  asks?: string[];
  /** What they want to talk about. */
  askText?: Record<string, string>;
  /** When a request was turned down; they may ask again after a week. */
  refused?: Record<string, string>;
  rooms: VoiceRoom[];
  reports: VoiceReport[];
};
export const getVoice = () => readStore<Data>("voice", () => ({ hosts: [], rooms: [], reports: [] }));
const save = (patch: Partial<Data>) => writeStore("voice", { ...getVoice(), ...patch });
export const changeRoom = (id: string, f: (r: VoiceRoom) => Partial<VoiceRoom>) => save({ rooms: getVoice().rooms.map((r) => (r.id === id ? { ...r, ...f(r) } : r)) });

const conf = () => ({ key: process.env.LIVEKIT_KEY ?? "", secret: process.env.LIVEKIT_SECRET ?? "", api: process.env.LIVEKIT_API ?? "http://127.0.0.1:7880" });
/** The sound server has been set up on this machine. */
export const voiceReady = () => !!(conf().key && conf().secret);
export const voiceOn = () => voiceReady() && !getVoice().off;
export const canHost = (fanId: string) => !!getVoice().everyone || getVoice().hosts.includes(fanId);
export function limitOf(fanId: string): Limit {
  const { limits, std } = getVoice();
  const own = limits?.[fanId];
  return { max: own?.max ?? std?.max ?? LIMIT.max, minutes: own?.minutes ?? std?.minutes ?? LIMIT.minutes };
}
export const openRooms = () => getVoice().rooms.filter((r) => !r.ended);
export const openRoom = (id: string) => openRooms().find((r) => r.id === id);
/** Reports and requests waiting in the panel. */
export const pendingVoice = () => getVoice().reports.filter((r) => !r.done).length + (getVoice().asks?.length ?? 0);

type Participant = { identity: string; state?: string; tracks?: { sid: string; source?: string; muted?: boolean }[]; permission?: { can_publish?: boolean } };

class ApiError extends Error {
  constructor(public code: string) {
    super(`livekit: ${code}`);
  }
}

/** One call to LiveKit's room service (its answers have snake_case names). */
async function api<T>(method: string, body: object, grant: object): Promise<T> {
  const { key, secret, api: base } = conf();
  const res = await fetch(`${base}/twirp/livekit.RoomService/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${liveToken(key, secret, { video: grant }, 60)}` },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
    cache: "no-store",
  });
  if (!res.ok) throw new ApiError(((await res.json().catch(() => null)) as { code?: string } | null)?.code ?? String(res.status));
  return (await res.json()) as T;
}
export const inRoom = <T>(method: string, room: string, body: object = {}) => api<T>(method, { room, ...body }, { roomAdmin: true, room });
/** Takes someone out; the entry they hold (made before this second) stops working too. */
const remove = (room: string, identity: string) => inRoom("RemoveParticipant", room, { identity, revokeTokenTs: Math.floor(Date.now() / 1000) + 1 });
/** The person or the room being gone already is as good as done. */
const orGone = (p: Promise<unknown>) =>
  p.then(
    () => {},
    (e) => {
      if (!(e instanceof ApiError && e.code === "not_found")) throw e;
    },
  );

export async function peopleIn(id: string): Promise<Participant[]> {
  try {
    return (await inRoom<{ participants?: Participant[] }>("ListParticipants", id)).participants ?? [];
  } catch (e) {
    if (e instanceof ApiError && e.code === "not_found") return [];
    throw e;
  }
}

let counted: { at: number; n: Record<string, number> } | undefined;
/** How many people are in each open room (asked at most every 2 seconds); empty when LiveKit doesn't answer. */
export async function roomCounts(): Promise<Record<string, number>> {
  if (!voiceReady() || !openRooms().length) return {};
  if (counted && Date.now() - counted.at < 2000) return counted.n;
  const n: Record<string, number> = {};
  // The people themselves: LiveKit's list of rooms has their number late.
  await Promise.all(
    openRooms().map(async ({ id }) => {
      n[id] = await peopleIn(id).then((p) => p.length, () => 0);
    }),
  );
  counted = { at: Date.now(), n };
  return n;
}

/** Whether the sound server answers (for the panel). */
export async function voiceAnswers(): Promise<boolean> {
  try {
    await api("ListRooms", {}, { roomList: true });
    return true;
  } catch {
    return false;
  }
}

type Result<T = object> = ({ error?: undefined } & T) | { error: string };
const SOUND_DOWN = "سرور صدا جواب نمی‌دهد. کمی بعد دوباره امتحان کنید.";
export const GONE = "این اتاق بسته شده است.";
/** Runs a step that needs LiveKit; its failure becomes a message for the fan. */
export async function guard<T extends object>(f: () => Promise<Result<T>>): Promise<Result<T>> {
  try {
    return await f();
  } catch (e) {
    console.error("voice:", (e as Error).message);
    return { error: SOUND_DOWN };
  }
}

const newKey = () => crypto.randomBytes(9).toString("base64url");

/** `closed`: only invited fans may come in. */
export function openVoiceRoom(fan: Fan, title: string, closed = false, about = ""): Result<{ id: string }> {
  if (!voiceOn()) return { error: "اتاق‌های صوتی فعلاً بسته است." };
  if (!canHost(fan.id)) return { error: "شما هنوز اجازهٔ ساختن اتاق ندارید." };
  const problem = titleProblem(title) ?? aboutProblem(about);
  if (problem) return { error: problem };
  const open = openRooms();
  if (open.some((r) => r.host === fan.id)) return { error: "شما یک اتاق باز دارید؛ اول آن را ببندید." };
  if (open.length >= MAX_ROOMS) return { error: "الان همهٔ اتاق‌ها پر است. کمی بعد دوباره امتحان کنید." };
  const at = new Date().toISOString();
  const room: VoiceRoom = { id: crypto.randomBytes(6).toString("hex"), title, host: fan.id, speakers: [], out: [], at, hostSeen: at, peak: 0, ...(about ? { about } : {}), ...limitOf(fan.id), ...(closed ? { key: newKey() } : {}) };
  save({ rooms: [room, ...getVoice().rooms].slice(0, 200) });
  return { id: room.id };
}

/** Tells something to everyone in the room (they take it only from the site: app/(site)/rooms/live.ts). */
export const tellRoom = (id: string, e: ChatEvent) => inRoom("SendData", id, { data: Buffer.from(JSON.stringify(e)).toString("base64"), kind: "RELIABLE", topic: "chat" });

/** The host (or the admin) writes what the talk is about; everyone in the room sees it at once. */
export function describeRoom(fan: Fan, id: string, about: string, admin: boolean): Result {
  const r = openRoom(id);
  if (!r) return { error: GONE };
  if (r.host !== fan.id && !admin) return { error: "این کار فقط با مدیر اتاق است." };
  const problem = aboutProblem(about);
  if (problem) return { error: problem };
  changeRoom(id, () => ({ about: about || undefined }));
  void tellRoom(id, { about }).catch(() => {});
  return {};
}

/** Invited: these fans may come in, with or without the secret link. */
export const letIn = (id: string, fans: string[]) => changeRoom(id, (r) => ({ let: [...new Set([...(r.let ?? []), ...fans])] }));

/** Only for the invited (with a fresh link: an older one stops working), or for every fan. Those who have been in stay welcome. */
export function lockRoom(id: string, on: boolean): Result {
  if (!openRoom(id)) return { error: GONE };
  changeRoom(id, () => ({ key: on ? newKey() : undefined }));
  return {};
}

export function timeOf(id: string): RoomTime {
  const r = openRoom(id);
  const end = r ? endOf(r) : Infinity;
  return r && Number.isFinite(end) ? { left: Math.max(0, end - Date.now()), length: end - Date.parse(r.at) } : null;
}

/** Fans who have just been let in and are on their way: they hold a place too. */
const coming = new Map<string, number>();
/** `given`: the key from the invitation link; `admin`: the site's admin, let in everywhere. */
export const joinVoiceRoom = (fan: Fan, id: string, given?: string, admin = false) =>
  guard<{ token: string; role: Role; title: string; votes: Record<string, Vote> }>(async () => {
    const r = openRoom(id);
    if (!r || !voiceOn() || Date.now() >= endOf(r)) return { error: GONE };
    if (r.out.includes(fan.id)) return { error: "مدیر اتاق شما را بیرون کرده است." };
    if (!admin && !mayEnter(r, fan.id, given)) return { error: "این اتاق فقط برای دعوت‌شده‌هاست. لینک دعوت را از مدیر اتاق بگیرید." };
    const role = roleIn(r, fan.id);
    // Tokens can't make rooms: only this does (it changes nothing when the room is there already).
    await api("CreateRoom", { name: id, emptyTimeout: 300, departureTimeout: 300 }, { roomCreate: true });
    // The host always gets in, also when the room is full.
    const here = (await peopleIn(id)).map((p) => p.identity);
    const others = here.filter((p) => p !== fan.id).length;
    const now = Date.now();
    for (const [k, at] of coming) if (now - at > 15_000) coming.delete(k);
    const guests = new Set([...here, ...[...coming.keys()].filter((k) => k.startsWith(`${id}|`)).map((k) => k.slice(id.length + 1))].filter((p) => p !== fan.id && p !== r.host)).size;
    const max = r.max ?? LIMIT.max;
    if (role !== "host" && max && guests >= max) return { error: "این اتاق پر است." };
    coming.set(`${id}|${fan.id}`, now);
    changeRoom(id, (x) => ({ peak: Math.max(x.peak, others + 1), let: [...new Set([...(x.let ?? []), fan.id])], ...(role === "host" ? { hostSeen: new Date().toISOString() } : {}) }));
    const { key, secret } = conf();
    return { token: liveToken(key, secret, joinClaims(id, fan, role, shownOf(r, fan.id)), 60), role, title: r.title, votes: Object.fromEntries(Object.entries(r.votes ?? {}).flatMap(([who, by]) => (by[fan.id] ? [[who, by[fan.id]]] : []))) };
  });

/** Raises or lowers the fan's hand; the host sees it at once. */
export const raiseHand = (fan: Fan, id: string, up: boolean) =>
  guard(async () => {
    if (!openRoom(id)) return { error: GONE };
    await orGone(inRoom("UpdateParticipant", id, { identity: fan.id, attributes: { hand: up ? String(Date.now()) : "" } }));
    return {};
  });

/** The host lets someone speak or makes them a listener again; a speaker may also step down. */
export const setSpeaker = (fan: Fan, id: string, who: string, on: boolean) =>
  guard(async () => {
    const r = openRoom(id);
    if (!r) return { error: GONE };
    if (r.host !== fan.id && !(who === fan.id && !on)) return { error: "این کار فقط با مدیر اتاق است." };
    if (who === r.host) return { error: "درخواست نامعتبر." };
    if (on && !r.speakers.includes(who) && r.speakers.length + 1 >= MAX_SPEAKERS) return { error: "جای سخنران‌ها پر است؛ اول یک نفر را به شنونده‌ها برگردانید." };
    if (on && !(await peopleIn(id)).some((p) => p.identity === who)) return { error: "این هوادار از اتاق رفته است." };
    changeRoom(id, (x) => ({ speakers: on ? [...new Set([...x.speakers, who])] : x.speakers.filter((s) => s !== who) }));
    const role: Role = on ? "speaker" : "listener";
    await orGone(inRoom("UpdateParticipant", id, { identity: who, permission: permissionOf(role), attributes: { role, hand: "" } }));
    return {};
  });

/** A speaker's own browser says how long they have just talked; everyone in the room sees the total. */
export const addSpoken = (fan: Fan, id: string, seconds: number) =>
  guard(async () => {
    const r = openRoom(id);
    if (!r) return { error: GONE };
    const before = r.spoke?.[fan.id] ?? 0;
    if (!(seconds > 0) || (roleIn(r, fan.id) === "listener" && !before)) return { error: "درخواست نامعتبر." };
    // Nobody has talked for longer than the room is open.
    const total = Math.round(Math.min(before + seconds, (Date.now() - Date.parse(r.at)) / 1000));
    changeRoom(id, (x) => ({ spoke: { ...x.spoke, [fan.id]: total } }));
    await orGone(inRoom("UpdateParticipant", id, { identity: fan.id, attributes: { spoke: String(total) } }));
    return {};
  });

const telling = new Set<string>();
/** Agrees or disagrees with a speaker, or takes the vote back (0). Who voted what is told to nobody. */
export const voteSpeaker = (fan: Fan, id: string, who: string, v: Vote | 0) =>
  guard(async () => {
    const r = openRoom(id);
    if (!r) return { error: GONE };
    if (who === fan.id || roleIn(r, who) === "listener") return { error: "درخواست نامعتبر." };
    if (!(await peopleIn(id)).some((p) => p.identity === fan.id)) return { error: "برای رأی دادن وارد اتاق شوید." };
    changeRoom(id, (x) => ({ votes: castVote(x.votes, who, fan.id, v) }));
    // Many votes come at once after a good word: they are shown together.
    const key = `${id}|${who}`;
    if (!telling.has(key)) {
      telling.add(key);
      setTimeout(() => {
        telling.delete(key);
        const now = openRoom(id);
        if (!now) return;
        const { up, down } = shownOf(now, who);
        orGone(inRoom("UpdateParticipant", id, { identity: who, attributes: { up, down } })).catch((e) => console.error("voice:", (e as Error).message));
      }, 300);
    }
    return {};
  });

/** Closes someone's microphone; they can open it again while they are a speaker. */
export const muteSpeaker = (fan: Fan, id: string, who: string) =>
  guard(async () => {
    const r = openRoom(id);
    if (!r) return { error: GONE };
    if (r.host !== fan.id) return { error: "این کار فقط با مدیر اتاق است." };
    const p = (await peopleIn(id)).find((x) => x.identity === who);
    for (const t of p?.tracks ?? []) if (!t.muted) await orGone(inRoom("MutePublishedTrack", id, { identity: who, trackSid: t.sid, muted: true }));
    return {};
  });

/** Sends someone out; they can't come back to this room. */
export const sendOut = (fan: Fan, id: string, who: string) =>
  guard(async () => {
    const r = openRoom(id);
    if (!r) return { error: GONE };
    if (r.host !== fan.id || who === r.host) return { error: "این کار فقط با مدیر اتاق است." };
    changeRoom(id, (x) => ({ out: [...new Set([...x.out, who])], speakers: x.speakers.filter((s) => s !== who) }));
    await orGone(remove(id, who));
    return {};
  });

async function close(id: string, by: VoiceRoom["endedBy"]) {
  changeRoom(id, () => ({ ended: new Date().toISOString(), endedBy: by, key: undefined, let: undefined, votes: undefined, poll: undefined }));
  const { [id]: _, ...chats } = readStore<Record<string, unknown>>("voice-chat", () => ({}));
  writeStore("voice-chat", chats);
  await orGone(api("DeleteRoom", { room: id }, { roomCreate: true }));
}
export const endVoiceRoom = (id: string, by: Fan | "admin") =>
  guard(async () => {
    const r = openRoom(id);
    if (!r) return {};
    if (by !== "admin" && r.host !== by.id) return { error: "این کار فقط با مدیر اتاق است." };
    await close(id, by === "admin" ? "admin" : "host");
    return {};
  });

export function reportVoice(fan: Fan, id: string, who: string | undefined, text: string): Result {
  const r = getVoice().rooms.find((x) => x.id === id);
  if (!r) return { error: GONE };
  if (text.length < 3) return { error: "در چند کلمه بنویسید چه شده است." };
  const { reports } = getVoice();
  if (reports.filter((x) => x.by === fan.id && x.room === id).length >= 5) return { error: "گزارش‌های شما رسیده است؛ ممنون." };
  const item: VoiceReport = { id: crypto.randomBytes(6).toString("hex"), room: id, title: r.title, by: fan.id, text: text.slice(0, 300), at: new Date().toISOString(), ...(who && getFans().some((f) => f.id === who) ? { who } : {}) };
  save({ reports: [item, ...reports].slice(0, 500) });
  return {};
}

export const setVoice = (v: { off?: boolean; everyone?: boolean; std?: Partial<Limit> }) => save(v);
const ASK_AGAIN_MS = 7 * 86_400_000;
export type HostState = "host" | "asked" | "refused" | "none";
/** Where a fan stands: may open rooms, waits for an answer, was turned down lately, or hasn't asked. */
export function hostState(fanId: string): HostState {
  const v = getVoice();
  if (canHost(fanId)) return "host";
  if (v.asks?.includes(fanId)) return "asked";
  return Date.now() - Date.parse(v.refused?.[fanId] ?? "") < ASK_AGAIN_MS ? "refused" : "none";
}
/** A fan asks to be allowed to open rooms; the admin answers in the panel. */
export function askToHost(fan: Fan, text: string): Result {
  if (!voiceOn()) return { error: "اتاق‌های صوتی فعلاً بسته است." };
  const problem = text ? titleProblem(text) : undefined;
  if (problem) return { error: problem };
  const state = hostState(fan.id);
  if (state === "refused") return { error: "درخواست قبلی شما پذیرفته نشد. یک هفته بعد می‌توانید دوباره درخواست بدهید." };
  const v = getVoice();
  if (state === "none") save({ asks: [...(v.asks ?? []), fan.id].slice(-500), askText: { ...v.askText, ...(text ? { [fan.id]: text } : {}) } });
  return {};
}
/** Gives or takes the right to open rooms; true when it answers a waiting request. `limit` also changes the room they have open. */
export function setHost(fanId: string, on: boolean, limit?: Partial<Limit>): boolean {
  const v = getVoice();
  const asked = !!v.asks?.includes(fanId);
  const { [fanId]: _text, ...askText } = v.askText ?? {};
  const { [fanId]: _at, ...refused } = v.refused ?? {};
  save({
    asks: v.asks?.filter((a) => a !== fanId),
    askText,
    refused: asked && !on ? { ...refused, [fanId]: new Date().toISOString() } : refused,
    limits: on && !limit ? v.limits : { ...v.limits, [fanId]: on ? limit! : {} },
    hosts: on ? [...new Set([...v.hosts, fanId])] : v.hosts.filter((h) => h !== fanId),
  });
  const room = on && limit && openRooms().find((r) => r.host === fanId);
  if (room) {
    changeRoom(room.id, () => limitOf(fanId));
    const time = timeOf(room.id);
    // Everyone's clock follows; a room whose time is already over closes now.
    void tellRoom(room.id, { time }).catch(() => {}).then(() => sweepRooms()).catch((e) => console.error("voice:", (e as Error).message));
  }
  return asked;
}
export const doneReport = (id: string) => save({ reports: getVoice().reports.map((r) => (r.id === id ? { ...r, done: true } : r)) });

let sweeping = false;
/**
 * Once a minute while a room is open: closes rooms the host has left or that were open too long (or
 * all of them when the section is switched off), and takes out people who may not be there.
 */
export async function sweepRooms(now = Date.now()) {
  if (sweeping || !voiceReady() || !openRooms().length) return;
  sweeping = true;
  try {
    const off = !!getVoice().off;
    for (const { id, ...times } of openRooms()) {
      // The end comes on time, not at the next minute.
      const left = endOf(times) - now;
      if (left > 0 && left < 60_000) setTimeout(() => void sweepRooms().catch((e) => console.error("voice:", (e as Error).message)), left + 200).unref();
      const people = await peopleIn(id).catch(() => undefined);
      const r = openRoom(id);
      if (!r) continue;
      // No answer from LiveKit: nobody can be heard, but a short restart shouldn't close the room.
      const hostHere = !!people?.some((p) => p.identity === r.host);
      const why = off ? "admin" : closeReason(r, hostHere, now);
      if (why) {
        await close(id, why).catch((e) => console.error("voice:", (e as Error).message));
        continue;
      }
      if (!people) continue;
      if (hostHere || people.length > r.peak) changeRoom(id, (x) => ({ peak: Math.max(x.peak, people.length), ...(hostHere ? { hostSeen: new Date(now).toISOString() } : {}) }));
      const fans = new Map(getFans().map((f) => [f.id, f]));
      for (const p of people) {
        const f = fans.get(p.identity);
        if (!f || f.blocked || r.out.includes(p.identity)) await orGone(remove(id, p.identity)).catch(() => {});
        // A listener's old token can't keep the microphone.
        else if (p.permission?.can_publish && roleIn(r, p.identity) === "listener")
          await orGone(inRoom("UpdateParticipant", id, { identity: p.identity, permission: permissionOf("listener"), attributes: { role: "listener" } })).catch(() => {});
      }
    }
  } finally {
    sweeping = false;
  }
}
