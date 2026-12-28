// Rules of the voice rooms: a fan opens a room and decides who speaks, the others listen.
// The sound itself goes through a LiveKit server (deploy/voice.sh); this site decides who may do what.

import crypto from "node:crypto";
import { badWord } from "./bad-words.ts";

/** The section's name, everywhere on the site (its English and Arabic are in lib/i18n/dict.ts). */
export const VOICE_NAME = "سکو";

/** People speaking at once, the host included. */
export const MAX_SPEAKERS = 8;
export const MAX_LISTENERS = 100;
export const MAX_ROOMS = 5;
export const MAX_TITLE = 60;
/** A room whose host is gone this long is closed; so is one open this long. */
export const HOST_GONE_MS = 5 * 60_000;
export const ROOM_MAX_MS = 4 * 3600_000;

export type Role = "host" | "speaker" | "listener";
export type VoiceRoom = {
  id: string;
  title: string;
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
  at: string;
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

export function titleProblem(title: string): string | undefined {
  if (title.length < 3 || title.length > MAX_TITLE) return "عنوان اتاق باید بین ۳ تا ۶۰ حرف باشد.";
  if (/https?:|www\.|\.(com|ir|me)\b|@|t\.me/i.test(title)) return "در عنوان اتاق لینک یا آیدی نگذارید.";
  if (badWord(title)) return "در عنوان اتاق کلمهٔ نامناسب هست.";
}

/** Why the room should be closed now, if it should. */
export function closeReason(r: VoiceRoom, hostHere: boolean, now: number): VoiceRoom["endedBy"] {
  if (now - Date.parse(r.at) > ROOM_MAX_MS) return "time";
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
export function joinClaims(room: string, fan: { id: string; name: string; avatar?: string }, role: Role, spoke = 0) {
  return {
    sub: fan.id,
    name: fan.name,
    metadata: JSON.stringify({ avatar: fan.avatar }),
    attributes: { role, ...(spoke ? { spoke: String(spoke) } : {}) },
    video: { room, roomJoin: true, canSubscribe: true, canPublish: role !== "listener", canPublishData: false, ...(role === "listener" ? {} : { canPublishSources: ["microphone"] }) },
  };
}
