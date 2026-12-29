// Rules of the voice rooms: a fan opens a room and decides who speaks, the others listen.
// The sound itself goes through a LiveKit server (deploy/voice.sh); this site decides who may do what.

import crypto from "node:crypto";
import { badWord } from "./bad-words.ts";
import { MAX_ABOUT, MAX_CHAT, MAX_POLL_OPTION, MAX_POLL_OPTIONS, MAX_POLL_Q, type RoomPoll } from "./voice-limits.ts";

/** The section's name, everywhere on the site (its English and Arabic are in lib/i18n/dict.ts). */
export const VOICE_NAME = "کافه نساجی";

/** People speaking at once, the host included. */
export const MAX_SPEAKERS = 8;
export const MAX_ROOMS = 5;
export const MAX_TITLE = 60;
/** A room whose host is gone this long is closed. */
export const HOST_GONE_MS = 5 * 60_000;

/** How many fans may be in a room besides its host, and how many minutes it stays open; 0: no limit. */
export type Limit = { max: number; minutes: number };
export const LIMIT: Limit = { max: 100, minutes: 240 };
/** What the admin can choose in the panel. */
export const MAX_CHOICES = [5, 10, 15, 20, 25, 30, 40, 50, 75, 100, 150, 200, 300, 0];
export const MINUTE_CHOICES = [10, 15, 20, 30, 45, 60, 90, 120, 180, 240, 0];
/** When the room closes by itself. */
export const endOf = (r: Pick<VoiceRoom, "at" | "minutes">) => {
  const m = r.minutes ?? LIMIT.minutes;
  return m ? Date.parse(r.at) + m * 60_000 : Infinity;
};

export type Vote = 1 | -1;
export type Role = "host" | "speaker" | "listener";
export type VoiceRoom = {
  id: string;
  title: string;
  /** What will be talked about, in the host's words. */
  about?: string;
  /** Fan ids: the host, those allowed to speak, those sent out. */
  host: string;
  speakers: string[];
  out: string[];
  /** Only invited fans may come in: the secret part of the invitation link. None: open to every fan. */
  key?: string;
  /** Those let in: invited by name, or here before. Kept until the room closes. */
  let?: string[];
  /** How many seconds each fan has talked. */
  spoke?: Record<string, number>;
  /** For each speaker, who agrees (1) or disagrees (-1) with them; kept until the room closes. */
  votes?: Record<string, Record<string, Vote>>;
  /** The host's question; `votes`: which answer each fan chose. */
  poll?: { id: string; q: string; options: string[]; votes: Record<string, number>; closed?: boolean };
  at: string;
  /** The room's limits (`Limit`), as they were given to its host. */
  max?: number;
  minutes?: number;
  /** When the host was last seen in the room. */
  hostSeen: string;
  /** Most people at once. */
  peak: number;
  ended?: string;
  endedBy?: "host" | "admin" | "empty" | "time";
};
export type VoiceReport = { id: string; room: string; title: string; by: string; who?: string; text: string; at: string; done?: boolean };

export const roleIn = (r: Pick<VoiceRoom, "host" | "speakers">, fanId: string): Role => (r.host === fanId ? "host" : r.speakers.includes(fanId) ? "speaker" : "listener");

/** Whether a fan may come in (someone sent out is refused before this). `key`: from the link they opened. */
export const mayEnter = (r: Pick<VoiceRoom, "host" | "key" | "let">, fanId: string | undefined, key?: string) =>
  !r.key || key === r.key || (!!fanId && (r.host === fanId || !!r.let?.includes(fanId)));

/** What everyone in the room sees of a fan besides the role: seconds talked, votes for and against. */
export function shownOf(r: Pick<VoiceRoom, "spoke" | "votes">, fanId: string): Record<string, string> {
  const all = Object.values(r.votes?.[fanId] ?? {});
  const up = all.filter((v) => v === 1).length;
  return { spoke: String(r.spoke?.[fanId] ?? ""), up: String(up || ""), down: String(all.length - up || "") };
}

/** One vote for each speaker; it can be changed or taken back (0). */
export function castVote(votes: VoiceRoom["votes"], who: string, by: string, v: Vote | 0): NonNullable<VoiceRoom["votes"]> {
  const { [by]: _, ...rest } = votes?.[who] ?? {};
  return { ...votes, [who]: v ? { ...rest, [by]: v } : rest };
}

const hasContact = (text: string) => /https?:|www\.|\.(com|ir|me)\b|@\w|t\.me/i.test(text) || /(?:[0-9۰-۹٠-٩][\s-]?){10,}/.test(text);

export function titleProblem(title: string): string | undefined {
  if (title.length < 3 || title.length > MAX_TITLE) return "عنوان اتاق باید بین ۳ تا ۶۰ حرف باشد.";
  if (/https?:|www\.|\.(com|ir|me)\b|@|t\.me/i.test(title)) return "در عنوان اتاق لینک یا آیدی نگذارید.";
  if (badWord(title)) return "در عنوان اتاق کلمهٔ نامناسب هست.";
}

export function aboutProblem(text: string): string | undefined {
  if (text.length > MAX_ABOUT) return "شرح موضوع حداکثر ۳۰۰ حرف است.";
  if (hasContact(text)) return "در شرح موضوع لینک، آیدی یا شماره نگذارید.";
  if (badWord(text)) return "در شرح موضوع کلمهٔ نامناسب هست.";
}

export function chatProblem(text: string): string | undefined {
  if (!text) return "چیزی بنویسید.";
  if (text.length > MAX_CHAT) return "هر پیام حداکثر ۲۰۰ حرف است.";
  if (hasContact(text)) return "در پیام لینک، آیدی یا شماره نگذارید.";
  if (badWord(text)) return "در پیام کلمهٔ نامناسب هست؛ با احترام بنویسید.";
}

export function pollProblem(q: string, options: string[]): string | undefined {
  if (q.length < 3 || q.length > MAX_POLL_Q) return "سؤال باید بین ۳ تا ۱۲۰ حرف باشد.";
  if (options.length < 2 || options.length > MAX_POLL_OPTIONS) return "بین ۲ تا ۶ گزینه بنویسید.";
  if (options.some((o) => !o || o.length > MAX_POLL_OPTION)) return "هر گزینه حداکثر ۵۰ حرف است.";
  if (new Set(options).size < options.length) return "دو گزینه مثل هم هستند.";
  if ([q, ...options].some(hasContact)) return "در نظرسنجی لینک، آیدی یا شماره نگذارید.";
  if ([q, ...options].some((t) => badWord(t))) return "در نظرسنجی کلمهٔ نامناسب هست.";
}

export function shownPoll(poll: VoiceRoom["poll"]): RoomPoll | null {
  if (!poll) return null;
  const all = Object.values(poll.votes);
  return { id: poll.id, q: poll.q, options: poll.options, counts: poll.options.map((_, i) => all.filter((v) => v === i).length), closed: !!poll.closed };
}

/** Why the room should be closed now, if it should. */
export function closeReason(r: VoiceRoom, hostHere: boolean, now: number): VoiceRoom["endedBy"] {
  if (now >= endOf(r)) return "time";
  if (!hostHere && now - Date.parse(r.hostSeen) > HOST_GONE_MS) return "empty";
}

/** What a role may do in the room, as LiveKit's participant permission. */
export const permissionOf = (role: Role) => ({
  canSubscribe: true,
  canPublish: role !== "listener",
  canPublishData: false,
  canPublishSources: role === "listener" ? [] : ["MICROPHONE"],
});

const b64 = (v: object) => Buffer.from(JSON.stringify(v)).toString("base64url");

/** A LiveKit access token (a JWT signed with the API secret). */
export function liveToken(key: string, secret: string, claims: object, seconds: number, now = Date.now()) {
  const s = Math.floor(now / 1000);
  const body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ iss: key, nbf: s - 10, exp: s + seconds, ...claims })}`;
  return `${body}.${crypto.createHmac("sha256", secret).update(body).digest("base64url")}`;
}

/** The token a fan joins with: this room only, and the microphone only for the host and speakers. */
export function joinClaims(room: string, fan: { id: string; name: string; avatar?: string }, role: Role, more: Record<string, string> = {}) {
  return {
    sub: fan.id,
    name: fan.name,
    metadata: JSON.stringify({ avatar: fan.avatar }),
    attributes: { role, ...more },
    video: { room, roomJoin: true, canSubscribe: true, canPublish: role !== "listener", canPublishData: false, ...(role === "listener" ? {} : { canPublishSources: ["microphone"] }) },
  };
}
