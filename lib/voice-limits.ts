// What the voice rooms' pages and the server both know (no server code here).

/** A line of the room's written chat, as everyone gets it. */
export type ChatLine = { id: string; by: string; name: string; avatar?: string; text: string; at: number; up: number; down: number };
/** What the site tells the people in the room about the chat. */
export type ChatEvent = { add: ChatLine } | { vote: string; up: number; down: number } | { del: string };
export const MAX_CHAT = 200;
