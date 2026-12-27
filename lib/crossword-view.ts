import { openPuzzle, solution, type Attempt, type OpenPuzzle, type Puzzle } from "./crossword-rules.ts";

/** What the browser may know about an attempt: the answers only once it is over. */
export type CrosswordView = {
  puzzle: OpenPuzzle;
  letters: string;
  checks: number;
  /** Milliseconds left by the server's clock. */
  left: number;
  done?: Attempt["done"];
  right?: string;
};

export const crosswordView = (a: Attempt, p: Puzzle): CrosswordView => ({
  puzzle: openPuzzle(p),
  letters: a.letters,
  checks: a.checks,
  left: a.done ? 0 : Math.max(0, a.start + a.ms - Date.now()),
  done: a.done,
  right: a.done && solution(p),
});
