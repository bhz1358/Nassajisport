import assert from "node:assert/strict";
import test from "node:test";
import { PUZZLES } from "../lib/crossword-puzzles.ts";
import { cellsOf, cleanLetters, crosswordTable, finish, isOver, letter, openPuzzle, puzzleIndex, scoreOf, solution, wrongCells } from "../lib/crossword-rules.ts";

test("every puzzle is sound: words cross with the same letters, stay inside and hang together", () => {
  for (const [n, p] of PUZZLES.entries()) {
    const at = new Map();
    const dirs = new Set();
    for (const w of p.words) {
      assert.ok(w.x + (w.down ? 1 : w.answer.length) <= p.w && w.y + (w.down ? w.answer.length : 1) <= p.h, `${n} ${w.answer}`);
      cellsOf(p, { ...w, len: w.answer.length }).forEach((c, i) => {
        assert.equal(letter(w.answer[i]), w.answer[i]);
        assert.equal(at.get(c) ?? w.answer[i], w.answer[i], `${n} ${w.answer}`);
        assert.ok(!dirs.has(`${c}${w.down}`), `${n}: ${w.answer} lies on another word`);
        dirs.add(`${c}${w.down}`);
        at.set(c, w.answer[i]);
      });
    }
    // No letters side by side that aren't a word of the list.
    for (const [down, step] of [[false, 1], [true, p.w]])
      for (const c of at.keys()) if (at.has(c + step) && (down || (c + 1) % p.w)) assert.ok(dirs.has(`${c}${down}`) && dirs.has(`${c + step}${down}`), `${n}: stray ${c}`);
    const reached = new Set([[...at.keys()][0]]);
    for (const c of reached) for (const w of p.words) { const cs = cellsOf(p, { ...w, len: w.answer.length }); if (cs.includes(c)) cs.forEach((x) => reached.add(x)); }
    assert.equal(reached.size, at.size, `${n}: in one piece`);
    assert.equal(new Set(p.words.map((w) => w.answer)).size, p.words.length);
  }
});

test("the open puzzle has no answers", () => assert.ok(!JSON.stringify(openPuzzle(PUZZLES[0])).includes("answer")));

test("letters, score and wrong squares", () => {
  const p = PUZZLES[0];
  const right = solution(p);
  assert.equal(cleanLetters(p, "x"), right.replace(/[^.]/g, "."));
  assert.equal(cleanLetters(p, right + "zzz"), right);
  assert.deepEqual([letter("آ"), letter("ئ"), letter("ك"), letter("a"), letter("با")], ["ا", "ی", "ک", "", ""]);
  assert.deepEqual(scoreOf(p, right), { words: 13, solved: true, points: 85 });
  const i = [...right].findIndex((c) => c !== ".");
  const bad = right.slice(0, i) + (right[i] === "ژ" ? "ض" : "ژ") + right.slice(i + 1);
  assert.deepEqual(wrongCells(p, bad), [i]);
  assert.equal(scoreOf(p, bad).solved, false);
});

test("time: over a little after the limit, and never more than it", () => {
  const p = PUZZLES[0];
  const a = { start: 0, ms: 600_000, letters: solution(p), checks: 3 };
  assert.equal(isOver(a, 605_000), false);
  assert.equal(isOver(a, 609_000), true);
  assert.equal(finish(p, a, 900_000).done.ms, 600_000);
});

test("table and the week's puzzle", () => {
  const d = (points, ms) => ({ points, ms, words: 0, solved: points === 85 });
  assert.deepEqual(crosswordTable([{ fanId: "a", done: d(40, 9) }, { fanId: "b", done: d(85, 9) }, { fanId: "a", done: d(45, 1) }, { fanId: "c", done: d(85, 5) }, { fanId: "z", done: d(0, 5) }]).map((r) => r.fanId), ["c", "b", "a"]);
  assert.deepEqual(["2026-12-26", "2027-01-02", "2027-02-20", "2026-12-19"].map((w) => puzzleIndex(w, 8)), [0, 1, 0, 7]);
});
