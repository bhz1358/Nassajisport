"use client";

// The voice room this browser is in. Kept outside React, so the sound goes on while the fan reads
// other pages of the site; pages and the small bar show it with useVoice().

import { useSyncExternalStore } from "react";
import type { ChatEvent, ChatLine, RoomPoll, RoomTime } from "@/lib/voice-limits";

/** What this file uses of livekit-client (public/vendor, loaded when a fan enters a room). */
type Publication = { source: string; isMuted: boolean; trackSid: string };
type LkParticipant = {
  identity: string; name?: string; metadata?: string; attributes: Record<string, string>; joinedAt?: Date;
  isLocal: boolean; isSpeaking: boolean; audioLevel: number; isMicrophoneEnabled: boolean; permissions?: { canPublish: boolean };
};
type LkTrack = { kind: string; attach(): HTMLMediaElement; detach(): HTMLMediaElement[] };
type LkRoom = {
  localParticipant: LkParticipant & { setMicrophoneEnabled(on: boolean): Promise<Publication | undefined> };
  remoteParticipants: Map<string, LkParticipant>;
  canPlaybackAudio: boolean;
  on(event: string, f: (...a: never[]) => void): LkRoom;
  connect(url: string, token: string): Promise<void>;
  disconnect(): Promise<void>;
  startAudio(): Promise<void>;
};
type Lib = { Room: new (o: object) => LkRoom };
declare global {
  interface Window {
    LivekitClient?: Lib;
    /** The Android app (1.6 and newer): keeps the sound on when the app is in the background. */
    NassajiVoice?: { start(title: string): void; stop(): void };
  }
}

const LIB = "/vendor/livekit-client-2.26.3.js";

export type Person = { id: string; name: string; avatar?: string; role: "host" | "speaker" | "listener"; mic: boolean; talking: boolean; /** How loud, 0 to 1. */ level: number; hand: number; me: boolean; turn: Turn; /** Fans who agree and disagree. */ up: number; down: number };
/** `since`: when the fan began to talk (0: not talking); `quiet`: when they paused; `total`: seconds of the turns before. */
export type Turn = { since: number; quiet: number; total: number };
export type VoiceState = {
  status: "idle" | "joining" | "live" | "again";
  id: string;
  title: string;
  people: Person[];
  /** This fan's votes: 1 agrees, -1 disagrees, by the speaker's id. */
  votes: Record<string, number>;
  /** The written chat, oldest first, and this fan's votes in it. */
  chat: ChatLine[];
  chatVotes: Record<string, number>;
  /** The host's question, and the answer this fan chose (-1: none yet). */
  poll: RoomPoll | null;
  choice: number;
  /** When the room closes (this device's clock; 0: no end) and how long it is open altogether. */
  ends: number;
  /** The topic, when the host has changed it since this page was drawn. */
  about?: string;
  length: number;
  /** The browser wants a tap before it plays sound. */
  silent: boolean;
  /** Why the fan is out, or what went wrong; a key of the dictionary. */
  note: string;
};
const EMPTY: VoiceState = { status: "idle", id: "", title: "", people: [], votes: {}, chat: [], chatVotes: {}, poll: null, choice: -1, ends: 0, length: 0, silent: false, note: "" };

let state = EMPTY;
let room: LkRoom | undefined;
const watchers = new Set<() => void>();
const set = (p: Partial<VoiceState>) => {
  state = { ...state, ...p };
  // Pop-up cards (app, quiz) wait while the fan is in a room.
  document.documentElement.toggleAttribute("data-voice", state.status !== "idle");
  watchers.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  watchers.add(f);
  return () => void watchers.delete(f);
};
export const useVoice = () => useSyncExternalStore(subscribe, () => state, () => EMPTY);

/** One request to the site; the answer's error is already in the page's language. */
export async function voicePost<T = object>(url: string, body: object): Promise<T & { error?: string }> {
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return await res.json();
  } catch {
    return { error: NO_NET } as T & { error?: string };
  }
}
export const NO_NET = "ارتباط برقرار نشد. اینترنت خود را بررسی کنید.";
const NO_SOUND = "صدا وصل نشد. اگر فیلترشکن روشن است خاموشش کنید یا با اینترنت دیگری امتحان کنید.";

function load(): Promise<Lib> {
  if (window.LivekitClient) return Promise.resolve(window.LivekitClient);
  return new Promise((ok, no) => {
    const s = document.createElement("script");
    s.src = LIB;
    s.onload = () => (window.LivekitClient ? ok(window.LivekitClient) : no(new Error("lib")));
    s.onerror = () => {
      s.remove();
      no(new Error("lib"));
    };
    document.head.append(s);
  });
}

function person(p: LkParticipant): Person {
  let avatar: string | undefined;
  try {
    avatar = JSON.parse(p.metadata || "{}").avatar;
  } catch {}
  const role = p.attributes.role === "host" || p.attributes.role === "speaker" ? p.attributes.role : "listener";
  const talking = p.isSpeaking && p.isMicrophoneEnabled;
  return { id: p.identity, name: p.name || "؟", avatar, role, mic: p.isMicrophoneEnabled, talking, turn: turnOf(p, talking), up: Number(p.attributes.up) || 0, down: Number(p.attributes.down) || 0, level: Math.min(1, p.audioLevel || 0), hand: Number(p.attributes.hand) || 0, me: p.isLocal };
}

/** A pause shorter than this is still the same turn. */
const PAUSE = 3000;
const turns = new Map<string, Turn & { told: string }>();
let postUrl = "";
/** The end of this fan's own turn, told to the site: it keeps the total for everyone. */
function tellTurn(t: Turn) {
  const s = Math.round(((t.quiet || Date.now()) - t.since) / 1000);
  // keepalive: also when the page is being closed.
  if (t.since && s) void fetch(postUrl, { method: "POST", keepalive: true, headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ev: "spoke", id: state.id, s }) }).catch(() => {});
}
function turnOf(p: LkParticipant, talking: boolean): Turn {
  const now = Date.now();
  const told = p.attributes.spoke ?? "";
  const t = turns.get(p.identity) ?? { since: 0, quiet: 0, total: Number(told) || 0, told };
  turns.set(p.identity, t);
  if (told !== t.told) {
    // The site's own number; it has the turn that has just ended in it.
    t.told = told;
    t.total = Number(told) || 0;
    if (t.quiet) t.since = t.quiet = 0;
  }
  if (talking) {
    t.since ||= now;
    t.quiet = 0;
  } else if (t.since) {
    t.quiet ||= now;
    if (now - t.quiet >= PAUSE) {
      if (p.isLocal) tellTurn(t);
      t.total += (t.quiet - t.since) / 1000;
      t.since = t.quiet = 0;
    } else setTimeout(refresh, PAUSE - (now - t.quiet));
  }
  return { since: t.since, quiet: t.quiet, total: t.total };
}
const tellMine = () => {
  const t = room && turns.get(room.localParticipant.identity);
  if (t) tellTurn(t);
};
if (typeof window !== "undefined") window.addEventListener("pagehide", tellMine);

let queued = false;
/** Many events come together (a room of a hundred): one redraw for each frame's worth. */
function refresh() {
  if (queued) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    if (!room) return;
    const all = [room.localParticipant, ...room.remoteParticipants.values()].sort((a, b) => (a.joinedAt?.getTime() ?? 0) - (b.joinedAt?.getTime() ?? 0));
    // Someone who left comes back with the site's total, not with the turn they left in.
    for (const id of turns.keys()) if (!all.some((p) => p.identity === id)) turns.delete(id);
    set({ people: all.map(person), silent: !room.canPlaybackAudio });
  }, 60);
}

function out(note: string) {
  room = undefined;
  turns.clear();
  document.querySelectorAll("audio[data-voice]").forEach((a) => a.remove());
  window.NassajiVoice?.stop();
  set({ ...EMPTY, id: note ? state.id : "", note });
}

/** `key`: the secret part of an invitation link. */
export async function joinRoom(url: string, id: string, key?: string) {
  if (state.status !== "idle") {
    if (state.id === id) return;
    await leaveRoom();
  }
  postUrl = url;
  set({ ...EMPTY, status: "joining", id });
  const [lib, res] = await Promise.all([load().catch(() => undefined), voicePost<{ token: string; title: string; votes: Record<string, number> }>(url, { ev: "join", id, key })]);
  if (state.id !== id || state.status !== "joining") return; // left meanwhile
  if (res.error) return out(res.error);
  if (!lib) return out(NO_NET);
  const r = new lib.Room({
    disconnectOnPageLeave: true,
    audioCaptureDefaults: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    // Speech: small enough for a weak connection.
    publishDefaults: { audioPreset: { maxBitrate: 24_000 }, dtx: true, red: true },
  });
  for (const ev of ["participantConnected", "participantDisconnected", "participantAttributesChanged", "participantPermissionsChanged", "trackMuted", "trackUnmuted", "localTrackPublished", "localTrackUnpublished", "trackPublished", "trackUnpublished", "activeSpeakersChanged", "audioPlaybackChanged"]) r.on(ev, refresh);
  r.on("trackSubscribed", (t: LkTrack) => {
    if (t.kind !== "audio") return;
    const a = t.attach();
    a.dataset.voice = "1";
    document.body.append(a);
    refresh();
  });
  r.on("trackUnsubscribed", (t: LkTrack) => t.detach().forEach((a) => a.remove()));
  r.on("dataReceived", (data: Uint8Array, from: unknown, _kind: unknown, topic?: string) => {
    // Only the site's own messages: they come from nobody in the room.
    if (room !== r || from || topic !== "chat") return;
    try {
      chatEvent(JSON.parse(new TextDecoder().decode(data)) as ChatEvent);
    } catch {}
  });
  r.on("reconnecting", () => room === r && set({ status: "again" }));
  r.on("reconnected", () => {
    if (room !== r) return;
    set({ status: "live" });
    refresh();
    void loadChat();
  });
  r.on("disconnected", (why?: number) => {
    if (room !== r || state.status === "joining") return;
    // LiveKit's DisconnectReason: 2 the same fan elsewhere, 4 sent out, 5 room closed.
    out(why === 4 ? "مدیر اتاق شما را بیرون کرده است." : why === 5 || why === 10 ? state.ends && Date.now() > state.ends - 3000 ? "زمان اتاق تمام شد. ممنون که بودید!" : "اتاق بسته شد. ممنون که بودید!" : why === 2 ? "شما از جای دیگری وارد این اتاق شدید." : "ارتباط با اتاق قطع شد.");
  });
  room = r;
  try {
    await r.connect(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/voice-rtc`, res.token);
  } catch {
    if (room === r) out(NO_SOUND);
    return;
  }
  if (room !== r) return void r.disconnect();
  set({ status: "live", title: res.title, votes: res.votes });
  void loadChat();
  window.NassajiVoice?.start(res.title);
  r.startAudio().catch(() => {}).finally(refresh);
}

/** When the site last told about the poll: an answer asked before that is older. */
let pollAt = 0;
const timeIn = (t: RoomTime) => ({ ends: t ? Date.now() + t.left : 0, length: t?.length ?? 0 });
function chatEvent(e: ChatEvent) {
  const { chat } = state;
  if ("add" in e) {
    if (!chat.some((l) => l.id === e.add.id)) set({ chat: [...chat, e.add].slice(-200) });
  } else if ("about" in e) set({ about: e.about });
  else if ("poll" in e) {
    pollAt = Date.now();
    set({ poll: e.poll, choice: e.poll && e.poll.id === state.poll?.id ? state.choice : -1 });
  } else if ("time" in e) set(timeIn(e.time));
  else if ("del" in e) set({ chat: chat.filter((l) => l.id !== e.del) });
  else set({ chat: chat.map((l) => (l.id === e.vote ? { ...l, up: e.up, down: e.down } : l)) });
}
/** What was written before the fan came in, or while the connection was away. */
async function loadChat() {
  const { id } = state;
  const asked = Date.now();
  const res = await voicePost<{ lines: ChatLine[]; votes: Record<string, number>; time: RoomTime; poll: RoomPoll | null; choice: number }>(postUrl, { ev: "chat", id });
  if (res.error || state.id !== id) return;
  const known = new Set(res.lines.map((l) => l.id));
  // Lines that came while the answer was on its way stay.
  const poll = pollAt > asked ? state.poll : res.poll;
  set({ ...timeIn(res.time), poll, choice: poll && poll.id === res.poll?.id ? res.choice : state.choice, chat: [...res.lines, ...state.chat.filter((l) => !known.has(l.id) && l.at > asked - 5000)].sort((a, b) => a.at - b.at), chatVotes: res.votes });
}
/** Agrees or disagrees with a written line; the same button again takes it back. */
export async function voteLine(line: string, v: 1 | -1): Promise<string | undefined> {
  const { id } = state;
  const old = state.chatVotes[line] ?? 0;
  const next = old === v ? 0 : v;
  set({ chatVotes: { ...state.chatVotes, [line]: next } });
  const { error } = await voicePost(postUrl, { ev: "sayvote", id, line, v: next });
  if (error && state.id === id) set({ chatVotes: { ...state.chatVotes, [line]: old } });
  return error;
}

/** Chooses an answer of the poll (another one: the vote moves there). */
export async function choose(choice: number): Promise<string | undefined> {
  const { id, poll, choice: old } = state;
  if (!poll || choice === old) return;
  set({ choice });
  const { error } = await voicePost(postUrl, { ev: "choose", id, poll: poll.id, v: choice });
  if (error && state.id === id && state.poll?.id === poll.id && state.choice === choice) set({ choice: old });
  return error;
}

export async function leaveRoom() {
  const r = room;
  tellMine();
  out("");
  await r?.disconnect().catch(() => {});
}
/** Agrees (1) or disagrees (-1) with a speaker; the same button again takes it back. What went wrong, if anything. */
export async function vote(who: string, v: 1 | -1): Promise<string | undefined> {
  const { id } = state;
  const old = state.votes[who] ?? 0;
  const next = old === v ? 0 : v;
  set({ votes: { ...state.votes, [who]: next } });
  const { error } = await voicePost(postUrl, { ev: "vote", id, who, v: next });
  if (error && state.id === id) set({ votes: { ...state.votes, [who]: old } });
  return error;
}
export const playSound = () => void room?.startAudio().finally(refresh);

/** Opens or closes the microphone; what went wrong, if anything. */
export async function setMic(on: boolean): Promise<string | undefined> {
  try {
    await room?.localParticipant.setMicrophoneEnabled(on);
    // Seen by the Android app as the moment it may use the microphone in the background.
    if (on) window.NassajiVoice?.start(state.title);
  } catch (e) {
    const name = (e as Error).name;
    if (name === "NotFoundError") return "میکروفونی پیدا نشد.";
    if (/NassajiSportApp/.test(navigator.userAgent) && !window.NassajiVoice) return "برای حرف زدن، نسخهٔ جدید اپ را نصب کنید؛ شنیدن با همین نسخه هم ممکن است.";
    if (name === "NotAllowedError") return "اجازهٔ میکروفون داده نشده است. از تنظیمات مرورگر یا گوشی به سایت اجازهٔ میکروفون بدهید.";
    return "میکروفون باز نشد. دوباره امتحان کنید.";
  } finally {
    refresh();
  }
}
