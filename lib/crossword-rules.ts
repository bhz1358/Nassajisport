// The weekly football crossword: rules only. The grid is read from right to left, so x counts from
// the right. A player's letters are one string, a character for each square, "." where it is empty.

export type PuzzleWord = { n: number; down: boolean; x: number; y: number; answer: string; clue: string };
export type Puzzle = { w: number; h: number; words: PuzzleWord[] };
/** What a player gets: no answers. */
export type OpenPuzzle = { w: number; h: number; words: (Omit<PuzzleWord, "answer"> & { len: number })[] };

export const WORD_POINTS = 5;
export const FULL_POINTS = 20;
export const CHECKS = 3;
export const MINUTES = 10;
/** The last letters may arrive this much after the time is up. */
export const GRACE_MS = 8_000;

/** Letters that share a key: آ and أ are ا, ئ and ي are ی … Anything else gives "". */
export function letter(c: string): string {
  const x = c.replace(/[آأإ]/g, "ا").replace(/[ئيى]/g, "ی").replace(/ك/g, "ک").replace(/ؤ/g, "و").replace(/ة/g, "ه");
  return /^[ابپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی]$/.test(x) ? x : "";
}

/** The squares of a word, first letter first. */
export const cellsOf = (p: { w: number }, w: { x: number; y: number; down: boolean; len: number }) =>
  Array.from({ length: w.len }, (_, i) => (w.y + (w.down ? i : 0)) * p.w + w.x + (w.down ? 0 : i));

export const openPuzzle = (p: Puzzle): OpenPuzzle => ({ w: p.w, h: p.h, words: p.words.map(({ answer, ...w }) => ({ ...w, len: answer.length })) });

export function solution(p: Puzzle): string {
  const out = Array<string>(p.w * p.h).fill(".");
  for (const w of p.words) cellsOf(p, { ...w, len: w.answer.length }).forEach((c, i) => (out[c] = w.answer[i]));
  return out.join("");
}

/** Letters from the browser, made safe: right length, known letters, only on the grid's squares. */
export function cleanLetters(p: Puzzle, v: unknown): string {
  const s = typeof v === "string" ? [...v] : [];
  return [...solution(p)].map((c, i) => (c === "." ? "." : letter(s[i] ?? "") || ".")).join("");
}

export function wrongCells(p: Puzzle, letters: string): number[] {
  const right = solution(p);
  return [...letters].flatMap((c, i) => (c !== "." && c !== right[i] ? [i] : []));
}

export function scoreOf(p: Puzzle, letters: string) {
  const words = p.words.filter((w) => cellsOf(p, { ...w, len: w.answer.length }).every((c, i) => letters[c] === w.answer[i])).length;
  const solved = words === p.words.length;
  return { words, solved, points: words * WORD_POINTS + (solved ? FULL_POINTS : 0) };
}

export type Attempt = {
  start: number;
  /** Set when it starts, so a change in the panel doesn't cut a running attempt. */
  ms: number;
  letters: string;
  checks: number;
  done?: { words: number; solved: boolean; points: number; ms: number };
};

/** Closes an attempt with the letters it has. */
export function finish(p: Puzzle, a: Attempt, now: number): Attempt {
  return a.done ? a : { ...a, done: { ...scoreOf(p, a.letters), ms: Math.min(a.ms, now - a.start) } };
}
export const isOver = (a: Attempt, now: number) => !!a.done || now > a.start + a.ms + GRACE_MS;

export type CrosswordRow = { fanId: string; points: number; ms: number; solved: number; played: number };

/** `rows`: one or several weeks. Best first: points, then less time. */
export function crosswordTable(rows: { fanId: string; done: NonNullable<Attempt["done"]> }[]): CrosswordRow[] {
  const by = new Map<string, CrosswordRow>();
  for (const { fanId, done } of rows) {
    const r = by.get(fanId) ?? { fanId, points: 0, ms: 0, solved: 0, played: 0 };
    by.set(fanId, { fanId, points: r.points + done.points, ms: r.ms + done.ms, solved: r.solved + (done.solved ? 1 : 0), played: r.played + 1 });
  }
  return [...by.values()].filter((r) => r.points > 0).sort((a, b) => b.points - a.points || a.ms - b.ms);
}

/** Which puzzle a week (its Saturday, yyyy-mm-dd) gets; they start again after the last one. */
export function puzzleIndex(week: string, count: number) {
  const n = Math.round((Date.parse(week) - Date.parse("2026-12-26")) / (7 * 86_400_000));
  return ((n % count) + count) % count;
}
