// Rules of the wall «پیام به تیم», without the store (tested in test/fan-wall.test.mjs).
import type { Fixture } from "./types";
import { fixtureKey } from "./predict-score.ts";

export const MAX_MESSAGE = 140;
export const MAX_CITY = 20;
/** Without a match ahead a message stays on the wall this long. */
export const WALL_DAYS = 14;
/** A match further away than this doesn't gather messages yet. */
const MATCH_AHEAD_DAYS = 21;
const DAY = 86_400_000;

export type WallMessage = {
  id: string;
  fanId: string;
  /** Name and city as they were when it was sent. */
  name: string;
  city?: string;
  /** "team", "coach" or a player's slug (then `toName` keeps the name). */
  to: string;
  toName?: string;
  text: string;
  at: string;
  status: "pending" | "published" | "rejected";
  reviewedAt?: string;
  reviewedBy?: string;
  /** Chosen by the editors: shown first, and kept after the season. */
  star?: boolean;
  /** The match it was written for. */
  match?: { key: string; home: string; away: string; date: string; round?: number };
};

/** One line, single spaces. */
export const tidyMessage = (s: string) => s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, " ").replace(/\s+/g, " ").trim();
/** Length as people count it: an emoji is one. */
export const messageLength = (s: string) => {
  const t = tidyMessage(s);
  return typeof Intl.Segmenter === "function" ? [...new Intl.Segmenter("fa", { granularity: "grapheme" }).segment(t)].length : [...t].length;
};

/** What an editor should look at twice. */
export function warningsOf(text: string): string[] {
  const latin = text.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  return [
    /https?:|www\.|\b[a-z0-9-]+\.(ir|com|org|net|me|io)\b|t\.me/i.test(latin) ? "لینک" : "",
    /(\d[\s\-_.]*){7,}/.test(latin) ? "شماره" : "",
    /(^|\s)@\w{3,}/.test(latin) ? "آیدی" : "",
  ].filter(Boolean);
}

export const matchFor = (next: Fixture | undefined, now: number): WallMessage["match"] =>
  next && (next.status === "live" || Date.parse(next.date) - now < MATCH_AHEAD_DAYS * DAY)
    ? { key: fixtureKey(next), home: next.home, away: next.away, date: next.date, round: next.round }
    : undefined;

/** Still on the wall? Until its match is over; without one, two weeks. */
export function onWall(m: WallMessage, fixtures: Fixture[], now: number): boolean {
  if (m.status !== "published") return false;
  const f = m.match && fixtures.find((x) => fixtureKey(x) === m.match!.key);
  if (f) return f.status !== "finished" && now - Date.parse(f.date) < DAY;
  if (m.match) return Date.parse(m.match.date) > now;
  return now - Date.parse(m.at) < WALL_DAYS * DAY;
}

/** A season runs from July to June. */
const seasonOf = (t: number) => {
  const d = new Date(t);
  return d.getUTCFullYear() - (d.getUTCMonth() < 6 ? 1 : 0);
};

/** To be deleted: turned down a week ago, or left from an earlier season and not chosen. */
export const isExpired = (m: WallMessage, now: number) =>
  m.status === "rejected" ? now - Date.parse(m.reviewedAt ?? m.at) > 7 * DAY : m.status === "published" && !m.star && seasonOf(Date.parse(m.at)) < seasonOf(now);
