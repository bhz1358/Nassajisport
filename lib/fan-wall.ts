// «پیام به تیم»: short messages from fans to the team, the coach or a player, published after an
// editor's approval (/admin/messages/), with likes. Rules: lib/fan-wall-rules.ts.
import crypto from "node:crypto";
import { tehranDay } from "./backup-plan.ts";
import { isExpired, matchFor, onWall, warningsOf, type WallMessage } from "./fan-wall-rules.ts";
import { getLeague, getNextClubMatch } from "./league";
import { getSettings } from "./settings";
import { getSquad } from "./squad";
import { readStore, writeStore } from "./store";

const STORE = "wall-messages";
const LIKES = "wall-likes";
type Like = { by: string; ip?: string };

export const getWallMessages = () => readStore<WallMessage[]>(STORE, () => []);
export const saveWallMessages = (list: WallMessage[]) => writeStore(STORE, list);
const getLikes = () => readStore<Record<string, Like[]>>(LIKES, () => ({}));

export const wallMatch = (now = Date.now()) => matchFor(getNextClubMatch(getLeague()), now);
export const pendingMessages = () => getWallMessages().filter((m) => m.status === "pending").length;

/** Has this fan sent today's message? (One that was turned down doesn't count.) */
export const sentToday = (fanId: string, now = Date.now()) =>
  getWallMessages().find((m) => m.fanId === fanId && m.status !== "rejected" && tehranDay(Date.parse(m.at)) === tehranDay(now));

export function addMessage(m: Pick<WallMessage, "fanId" | "name" | "city" | "to" | "text">): WallMessage {
  const toName = getSquad().players.find((p) => p.slug === m.to)?.name;
  const made: WallMessage = { ...m, id: crypto.randomBytes(6).toString("hex"), toName, at: new Date().toISOString(), status: getSettings().messagesDirect && !warningsOf(m.text).length ? "published" : "pending", match: wallMatch() };
  saveWallMessages([made, ...getWallMessages()]);
  return made;
}

export type Shown = WallMessage & { likes: number; liked: boolean };

/** Published messages with their likes, newest first; `current`: those still on the wall. */
export function wall(by: string[] = []): (Shown & { current: boolean })[] {
  const likes = getLikes();
  const { fixtures } = getLeague();
  const now = Date.now();
  return getWallMessages()
    .filter((m) => m.status === "published")
    .map((m) => {
      const list = likes[m.id] ?? [];
      return { ...m, likes: list.length, liked: list.some((l) => by.includes(l.by)), current: onWall(m, fixtures, now) };
    })
    .sort((a, b) => b.at.localeCompare(a.at));
}

export const likeCounts = (): Record<string, number> => Object.fromEntries(Object.entries(getLikes()).map(([k, v]) => [k, v.length]));

/** How many likes one address may give a message without an account. */
const PER_ADDRESS = 5;

/** Likes or takes the like back. `ids`: who this visitor is, the first one is written down. */
export function toggleLike(id: string, ids: string[], ip?: string): { likes: number; liked: boolean } | undefined {
  if (!getWallMessages().some((m) => m.id === id && m.status === "published")) return undefined;
  const all = getLikes();
  const list = all[id] ?? [];
  if (list.some((l) => ids.includes(l.by))) {
    const next = list.filter((l) => !ids.includes(l.by));
    writeStore(LIKES, { ...all, [id]: next });
    return { likes: next.length, liked: false };
  }
  if (ip && list.filter((l) => l.ip === ip).length >= PER_ADDRESS) return { likes: list.length, liked: false };
  writeStore(LIKES, { ...all, [id]: [...list, { by: ids[0], ...(ip ? { ip } : {}) }] });
  return { likes: list.length + 1, liked: true };
}

export function deleteMessages(ids: string[]) {
  saveWallMessages(getWallMessages().filter((m) => !ids.includes(m.id)));
  const likes = getLikes();
  if (ids.some((id) => likes[id])) writeStore(LIKES, Object.fromEntries(Object.entries(likes).filter(([k]) => !ids.includes(k))));
}

/** Run by the scheduler. */
export function cleanWall(now = Date.now()) {
  const old = getWallMessages().filter((m) => isExpired(m, now)).map((m) => m.id);
  if (old.length) deleteMessages(old);
}
