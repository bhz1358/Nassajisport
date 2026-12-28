import crypto from "node:crypto";
import { getFans, type Fan } from "./fans";
import { readStore, writeStore } from "./store";
import { GONE, guard, inRoom, openRoom, openRooms, peopleIn, timeOf } from "./voice";
import type { ChatEvent, ChatLine, RoomTime } from "./voice-limits";
import { chatProblem, type Vote } from "./voice-rules";

// The written chat beside a voice room. It lives as long as the room does. Only the site writes to
// the room (fans can't send data to each other), so every line has passed the checks here.

type Line = { id: string; by: string; text: string; at: number; votes: Record<string, Vote> };
type Data = Record<string, Line[]>;
const KEEP = 200;
const WAIT = 2000;

const all = () => readStore<Data>("voice-chat", () => ({}));
const linesOf = (room: string) => all()[room] ?? [];
/** Saves one room's lines; those of closed rooms go. */
function save(room: string, lines: Line[]) {
  const open = new Set(openRooms().map((r) => r.id));
  writeStore("voice-chat", { ...Object.fromEntries(Object.entries(all()).filter(([id]) => open.has(id))), [room]: lines.slice(-KEEP) });
}

function shown(l: Line, fan?: Fan): ChatLine {
  const votes = Object.values(l.votes);
  const up = votes.filter((v) => v === 1).length;
  return { id: l.id, by: l.by, name: fan?.name ?? "؟", avatar: fan?.avatar, text: l.text, at: l.at, up, down: votes.length - up };
}
const tellAll = (room: string, e: ChatEvent) => inRoom("SendData", room, { data: Buffer.from(JSON.stringify(e)).toString("base64"), kind: "RELIABLE", topic: "chat" });

const OUTSIDE = { error: "برای نوشتن و رأی دادن وارد اتاق شوید." };
const BAD = { error: "درخواست نامعتبر." };
const isIn = async (room: string, fan: Fan) => (await peopleIn(room)).some((p) => p.identity === fan.id);

/** What has been written so far, with this fan's own votes, and the time the room has. */
export const readChat = (fan: Fan, room: string) =>
  guard<{ lines: ChatLine[]; votes: Record<string, Vote>; time: RoomTime }>(async () => {
    if (!openRoom(room)) return { error: GONE };
    if (!(await isIn(room, fan))) return OUTSIDE;
    const fans = new Map(getFans().map((f) => [f.id, f]));
    const lines = linesOf(room);
    return { time: timeOf(room), lines: lines.map((l) => shown(l, fans.get(l.by))), votes: Object.fromEntries(lines.flatMap((l) => (l.votes[fan.id] ? [[l.id, l.votes[fan.id]]] : []))) };
  });

const wrote = new Map<string, number>();
export const writeChat = (fan: Fan, room: string, text: string) =>
  guard(async () => {
    if (!openRoom(room)) return { error: GONE };
    const problem = chatProblem(text);
    if (problem) return { error: problem };
    if (Date.now() - (wrote.get(fan.id) ?? 0) < WAIT) return { error: "کمی آهسته‌تر؛ چند ثانیه بعد دوباره بفرستید." };
    if (!(await isIn(room, fan))) return OUTSIDE;
    wrote.set(fan.id, Date.now());
    const line: Line = { id: crypto.randomBytes(5).toString("hex"), by: fan.id, text, at: Date.now(), votes: {} };
    save(room, [...linesOf(room), line]);
    await tellAll(room, { add: shown(line, fan) });
    return {};
  });

export const voteChat = (fan: Fan, room: string, id: string, v: Vote | 0) =>
  guard(async () => {
    if (!openRoom(room)) return { error: GONE };
    if (!(await isIn(room, fan))) return OUTSIDE;
    const line = linesOf(room).find((l) => l.id === id);
    if (!line || line.by === fan.id) return BAD;
    const { [fan.id]: _, ...rest } = line.votes;
    const next = { ...line, votes: v ? { ...rest, [fan.id]: v } : rest };
    save(room, linesOf(room).map((l) => (l.id === id ? next : l)));
    const { up, down } = shown(next);
    await tellAll(room, { vote: id, up, down });
    return {};
  });

/** The room's host and the site's admin remove any line, a fan their own. */
export const removeChat = (fan: Fan, room: string, id: string, admin: boolean) =>
  guard(async () => {
    const r = openRoom(room);
    if (!r) return { error: GONE };
    const line = linesOf(room).find((l) => l.id === id);
    if (!line) return {};
    if (!admin && r.host !== fan.id && line.by !== fan.id) return { error: "این کار فقط با مدیر اتاق است." };
    save(room, linesOf(room).filter((l) => l.id !== id));
    await tellAll(room, { del: id });
    return {};
  });
