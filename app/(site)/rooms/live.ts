"use client";

// The voice room this browser is in. Kept outside React, so the sound goes on while the fan reads
// other pages of the site; pages and the small bar show it with useVoice().

import { useSyncExternalStore } from "react";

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

export type Person = { id: string; name: string; avatar?: string; role: "host" | "speaker" | "listener"; mic: boolean; talking: boolean; /** How loud, 0 to 1. */ level: number; hand: number; me: boolean };
export type VoiceState = {
  status: "idle" | "joining" | "live" | "again";
  id: string;
  title: string;
  people: Person[];
  /** The browser wants a tap before it plays sound. */
  silent: boolean;
  /** Why the fan is out, or what went wrong; a key of the dictionary. */
  note: string;
};
const EMPTY: VoiceState = { status: "idle", id: "", title: "", people: [], silent: false, note: "" };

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
  return { id: p.identity, name: p.name || "؟", avatar, role, mic: p.isMicrophoneEnabled, talking: p.isSpeaking && p.isMicrophoneEnabled, level: Math.min(1, p.audioLevel || 0), hand: Number(p.attributes.hand) || 0, me: p.isLocal };
}

let queued = false;
/** Many events come together (a room of a hundred): one redraw for each frame's worth. */
function refresh() {
  if (queued) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    if (!room) return;
    const all = [room.localParticipant, ...room.remoteParticipants.values()].sort((a, b) => (a.joinedAt?.getTime() ?? 0) - (b.joinedAt?.getTime() ?? 0));
    set({ people: all.map(person), silent: !room.canPlaybackAudio });
  }, 60);
}

function out(note: string) {
  room = undefined;
  document.querySelectorAll("audio[data-voice]").forEach((a) => a.remove());
  window.NassajiVoice?.stop();
  set({ ...EMPTY, id: note ? state.id : "", note });
}

export async function joinRoom(url: string, id: string) {
  if (state.status !== "idle") {
    if (state.id === id) return;
    await leaveRoom();
  }
  set({ ...EMPTY, status: "joining", id });
  const [lib, res] = await Promise.all([load().catch(() => undefined), voicePost<{ token: string; title: string }>(url, { ev: "join", id })]);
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
  r.on("reconnecting", () => room === r && set({ status: "again" }));
  r.on("reconnected", () => {
    if (room !== r) return;
    set({ status: "live" });
    refresh();
  });
  r.on("disconnected", (why?: number) => {
    if (room !== r || state.status === "joining") return;
    // LiveKit's DisconnectReason: 2 the same fan elsewhere, 4 sent out, 5 room closed.
    out(why === 4 ? "مدیر اتاق شما را بیرون کرده است." : why === 5 || why === 10 ? "اتاق بسته شد. ممنون که بودید!" : why === 2 ? "شما از جای دیگری وارد این اتاق شدید." : "ارتباط با اتاق قطع شد.");
  });
  room = r;
  try {
    await r.connect(`${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/voice-rtc`, res.token);
  } catch {
    if (room === r) out(NO_SOUND);
    return;
  }
  if (room !== r) return void r.disconnect();
  set({ status: "live", title: res.title });
  window.NassajiVoice?.start(res.title);
  r.startAudio().catch(() => {}).finally(refresh);
}

export async function leaveRoom() {
  const r = room;
  out("");
  await r?.disconnect().catch(() => {});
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
