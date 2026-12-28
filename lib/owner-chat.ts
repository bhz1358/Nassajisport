// Who is told in Telegram about new fan reports: accounts (@username) chosen by an admin in the
// panel. A bot can't write to a @username: each person writes to the bot once, Telegram itself
// says which account sent it, and from then on that chat is remembered (until removed in the panel).

import { readStore, writeStore } from "./store.ts";

export type Recipient = {
  /** Telegram username, lower case, without @. */
  username: string;
  chatId?: number;
  linkedAt?: string;
  /**
   * Fan reports this person hasn't been told about yet (Telegram unreachable, or not linked).
   * «id#media»: the details arrived, the message with the photos and video hasn't. «id#video»: only
   * the video is left (it goes on its own after the whole message failed). «ask:fan id»: a request to open voice rooms.
   */
  queue: string[];
  /** Failed tries of the first one's files. */
  tries?: number;
  lastSent?: string;
  /** Also told about requests to open voice rooms; unset: the first two people are. */
  rooms?: boolean;
  lastError?: string;
};

const START = ["behzadghodsi", "haftpich"];

/** Before there could be several people, the file held the first one's fields directly. */
type Stored = { people?: Recipient[] } & Partial<Omit<Recipient, "username">>;

export function getRecipients(): Recipient[] {
  const { people, ...first } = readStore<Stored>("owner-telegram", () => ({}));
  return people ?? START.map((username, i) => ({ queue: [], ...(i === 0 ? first : {}), username }));
}
const save = (people: Recipient[]) => writeStore("owner-telegram", { people });

export const patchRecipient = (username: string, patch: Partial<Recipient>) =>
  save(getRecipients().map((p) => (p.username === username ? { ...p, ...patch } : p)));

/** «@Name», «t.me/name» or «name» → "name"; undefined when it can't be a Telegram username. */
export function cleanUsername(v: string): string | undefined {
  const u = v.trim().replace(/^(https?:\/\/)?t\.me\//i, "").replace(/^@/, "").replace(/\/$/, "").toLowerCase();
  return /^[a-z][a-z0-9_]{3,31}$/.test(u) ? u : undefined;
}

export function addRecipient(username: string) {
  if (!getRecipients().some((p) => p.username === username)) save([...getRecipients(), { username, queue: [] }]);
}
export const removeRecipient = (username: string) => save(getRecipients().filter((p) => p.username !== username));

export const queueReport = (id: string) => save(getRecipients().map((p) => ({ ...p, queue: [...p.queue, id] })));

export const wantsRooms = (p: Recipient) => p.rooms ?? START.includes(p.username);
/** A fan asked to be allowed to open voice rooms. */
export const queueRoomAsk = (fanId: string) =>
  save(getRecipients().map((p) => (wantsRooms(p) && !p.queue.includes(`ask:${fanId}`) ? { ...p, queue: [...p.queue, `ask:${fanId}`] } : p)));

/** Sends a report's files again to everyone (their details came before). */
export const requeueReport = (id: string) =>
  save(getRecipients().map((p) => ({ ...p, tries: undefined, queue: [...p.queue.filter((x) => x.split("#")[0] !== id), `${id}#media`] })));

/** Remembers the chat when the message is from a chosen account; true only the first time. */
export function linkRecipient(from: string | undefined, chatId: number): boolean {
  const p = getRecipients().find((x) => x.username === from?.toLowerCase());
  if (!p || p.chatId) return false;
  patchRecipient(p.username, { chatId, linkedAt: new Date().toISOString(), lastError: undefined });
  return true;
}
