import { PUZZLES } from "./crossword-puzzles.ts";
import { CHECKS, cleanLetters, finish, isOver, MINUTES, puzzleIndex, scoreOf, wrongCells, type Attempt } from "./crossword-rules.ts";
import { weekStart } from "./quiz.ts";
import { readStore, writeStore } from "./store";

// Store of the weekly crossword: one timed attempt for each fan a week. The clock is the server's:
// closing the page or changing the phone's time doesn't stop it.

type Data = { off?: boolean; minutes?: number; weeks: Record<string, Record<string, Attempt>> };
const data = () => readStore<Data>("crossword", () => ({ weeks: {} }));

export const crosswordOff = () => !!data().off;
export const crosswordMinutes = () => data().minutes ?? MINUTES;
export const puzzleOf = (week = weekStart()) => PUZZLES[puzzleIndex(week, PUZZLES.length)];

function save(week: string, fanId: string, a: Attempt | undefined) {
  const d = data();
  const list = { ...d.weeks[week] };
  if (a) list[fanId] = a;
  else delete list[fanId];
  writeStore("crossword", { ...d, weeks: { ...d.weeks, [week]: list } });
}

/** The fan's attempt this week; one whose time has run out is closed with its last saved letters. */
export function attemptOf(fanId: string, week = weekStart(), now = Date.now()): Attempt | undefined {
  const a = data().weeks[week]?.[fanId];
  if (!a || a.done || !isOver(a, now)) return a;
  const closed = finish(puzzleOf(week), a, now);
  save(week, fanId, closed);
  return closed;
}

/** Results of a week, or of all of them. */
export function crosswordResults(week?: string) {
  const now = Date.now();
  return Object.entries(data().weeks)
    .filter(([w]) => !week || w === week)
    .flatMap(([w, list]) =>
      Object.entries(list).flatMap(([fanId, a]) => (isOver(a, now) ? [{ fanId, week: w, done: finish(puzzleOf(w), a, now).done! }] : [])),
    );
}

export function startCrossword(fanId: string): Attempt | { error: string } {
  const old = attemptOf(fanId);
  if (old) return old;
  if (crosswordOff()) return { error: "جدول فعلاً بسته است." };
  const a: Attempt = { start: Date.now(), ms: crosswordMinutes() * 60_000, letters: cleanLetters(puzzleOf(), ""), checks: CHECKS };
  save(weekStart(), fanId, a);
  return a;
}

/** "save" keeps the letters, "check" also marks the wrong ones (three times), "end" closes the attempt. A full right grid closes by itself. */
export function playCrossword(fanId: string, ev: "save" | "check" | "end", letters: unknown): { attempt: Attempt; wrong?: number[] } | { error: string } {
  const week = weekStart();
  const now = Date.now();
  const a = attemptOf(fanId, week, now);
  if (!a) return { error: "اول جدول را شروع کنید." };
  if (a.done) return { attempt: a };
  if (ev === "check" && a.checks < 1) return { error: "بررسی‌های شما تمام شده است." };
  const p = puzzleOf(week);
  let next: Attempt = { ...a, letters: cleanLetters(p, letters), checks: a.checks - (ev === "check" ? 1 : 0) };
  if (ev === "end" || scoreOf(p, next.letters).solved) next = finish(p, next, now);
  save(week, fanId, next);
  return { attempt: next, wrong: ev === "check" ? wrongCells(p, next.letters) : undefined };
}

export function setCrossword(v: { off?: boolean; minutes?: number }) {
  writeStore("crossword", { ...data(), ...v });
}

/** Another chance this week: the fan's attempt is removed. */
export const resetCrossword = (fanId: string) => save(weekStart(), fanId, undefined);
