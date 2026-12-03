// Text commentary of a Nassaji match: channel posts tagged #گزارش_متنی on match day, one line
// per post in the order they were posted, shown under the match report. Kept per fixture
// (DATA_DIR/match-commentary.json), so lines posted before the report is saved show up once it is.

import { getLeague } from "./league";
import { fixtureKey } from "./predict-score";
import { HOME_TEAM } from "./site";
import { readStore, writeStore } from "./store";
import type { Fixture } from "./types";

export type CommentaryLine = {
  /** "chatId:messageId" for a channel post (an edit of the post updates its line). */
  id: string;
  /** When it was posted, ISO. */
  at: string;
  text: string;
};

const STORE = "match-commentary";
const all = () => readStore<Record<string, CommentaryLine[]>>(STORE, () => ({}));

export const getCommentary = (f: Fixture | undefined): CommentaryLine[] => (f ? all()[fixtureKey(f)] ?? [] : []);

export function saveCommentary(key: string, lines: CommentaryLine[]) {
  const a = { ...all() };
  if (lines.length) a[key] = [...lines].sort((x, y) => x.at.localeCompare(y.at));
  else delete a[key];
  writeStore(STORE, a);
}

/** Adds the line, or replaces the text of the line with the same id (an edited post). */
export function putLine(key: string, line: CommentaryLine) {
  const lines = all()[key] ?? [];
  const i = lines.findIndex((l) => l.id === line.id);
  saveCommentary(key, i >= 0 ? lines.map((l, k) => (k === i ? { ...l, text: line.text } : l)) : [...lines, line]);
}

/** The Nassaji match a post at time `t` belongs to: kick-off within 12 hours of it, the nearest. */
export function matchAt(t: number): Fixture | undefined {
  return getLeague()
    .fixtures.filter((f) => (f.home === HOME_TEAM || f.away === HOME_TEAM) && Math.abs(Date.parse(f.date) - t) < 12 * 3_600_000)
    .sort((a, b) => Math.abs(Date.parse(a.date) - t) - Math.abs(Date.parse(b.date) - t))[0];
}

/** A post tagged #گزارش_متنی (also «#گزارش‌متنی», «#گزارش متنی»). */
export const isCommentaryPost = (text: string) => /#گزارش[_\s‌]?متنی/u.test(text);

/**
 * The post's text as one line: without the tag, other hashtags, the 🌍 mark and the channel's
 * sign-off; its own line breaks become spaces.
 */
export function commentaryText(text: string, isSignOff: (line: string) => boolean): string {
  const lines = text
    .replace(/\r/g, "")
    .replace(/#گزارش[_\s‌]?متنی/gu, " ")
    .replace(/🌍/gu, " ")
    .split("\n")
    .map((l) => l.trim());
  while (lines.length && (!lines.at(-1) || isSignOff(lines.at(-1)!) || /^(#\S+\s*)+$/.test(lines.at(-1)!))) lines.pop();
  return lines
    .filter((l) => l && !/^(#\S+\s*)+$/.test(l))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
