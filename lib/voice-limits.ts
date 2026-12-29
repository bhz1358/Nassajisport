// What the voice rooms' pages and the server both know (no server code here).

/** A line of the room's written chat, as everyone gets it. */
export type ChatLine = { id: string; by: string; name: string; avatar?: string; text: string; at: number; up: number; down: number };
/** What the site tells the people in the room about the chat. */
export type ChatEvent = { add: ChatLine } | { vote: string; up: number; down: number } | { del: string } | { time: RoomTime } | { about: string } | { poll: RoomPoll | null };
/** The host's question as everyone sees it: the votes only as numbers. */
export type RoomPoll = { id: string; q: string; options: string[]; counts: number[]; closed: boolean } 
/** Milliseconds: until the room closes, and from its opening to its end. None: no end. */
export type RoomTime = { left: number; length: number } | null;
/** The last reminder that is due (15, 10 or 5 minutes before the end), or 0. A short room skips those before its beginning. */
export const warnMark = (left: number, length: number) => [5, 10, 15].find((m) => left > 0 && left <= m * 60_000 && m * 60_000 < length) ?? 0;
export const MAX_CHAT = 200;
export const MAX_ABOUT = 300;
export const MAX_POLL_Q = 120;
export const MAX_POLL_OPTION = 50;
export const MAX_POLL_OPTIONS = 6;
