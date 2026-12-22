import { readStore, writeStore } from "./store.ts";

// Messages the panel sends to the Android app's users as phone notifications. The app
// asks /go/notices/ every 15 minutes or so for messages newer than the last one it showed.

export type Notice = { id: number; title: string; body: string; url?: string; at: string; by?: string };

const STORE = "app-notices";
const KEEP = 50;
/** A phone that was off for longer than this does not get old messages all at once. */
const FRESH_MS = 2 * 86_400_000;

export const getNotices = () => readStore<Notice[]>(STORE, () => []);

export function addNotice(n: Omit<Notice, "id" | "at">): Notice {
  const list = getNotices();
  const notice: Notice = { ...n, id: (list[0]?.id ?? 0) + 1, at: new Date().toISOString() };
  writeStore(STORE, [notice, ...list].slice(0, KEEP));
  return notice;
}

export function deleteNotice(id: number) {
  writeStore(
    STORE,
    getNotices().filter((n) => n.id !== id),
  );
}

/** Links in a notice: a page of the site, written as /path/ or as the full address. */
export function noticeUrl(v: string, site: string): string | undefined {
  if (!v) return undefined;
  if (/^\/(?!\/)[^\s]*$/.test(v)) return v;
  try {
    const u = new URL(v);
    const host = new URL(site).host.replace(/^www\./, "");
    if (u.protocol === "https:" && u.host.replace(/^www\./, "") === host) return u.pathname + u.search + u.hash;
  } catch {}
  return undefined;
}

/**
 * What a phone that last saw `after` gets: newer, recent messages, oldest first (at most 3).
 * `after` below 0 means a new phone: it only learns the newest id.
 */
export function noticesAfter(list: Notice[], after: number, now = Date.now()) {
  const latest = list[0]?.id ?? 0;
  if (after < 0) return { latest, notices: [] };
  const notices = list
    .filter((n) => n.id > after && now - Date.parse(n.at) < FRESH_MS)
    .slice(0, 3)
    .reverse()
    .map(({ id, title, body, url }) => ({ id, title, body, url }));
  return { latest, notices };
}
