import { test } from "node:test";
import assert from "node:assert/strict";
import { pickQuestion, pointsFor, quizTable, shuffledOrder, streakOf } from "../lib/quiz-plan.ts";

const qs = Array.from({ length: 30 }, (_, i) => ({ id: `q${i}`, q: `?${i}`, options: ["a", "b", "c", "d"], answer: 0 }));

test("fans get different questions on the same day, and never one they were asked", () => {
  const picks = new Set(["f1", "f2", "f3", "f4", "f5"].map((f) => pickQuestion(qs, new Set(), `${f}|2026-12-24`).id));
  assert.ok(picks.size >= 3);
  const asked = new Set(qs.slice(0, 29).map((q) => q.id));
  assert.equal(pickQuestion(qs, asked, "f1|d").id, "q29");
  // Every question asked: start again.
  assert.ok(pickQuestion(qs, new Set(qs.map((q) => q.id)), "f1|d"));
  assert.equal(pickQuestion(qs.map((q) => ({ ...q, off: true })), new Set(), "k"), undefined);
});

test("answers are shuffled the same way for the same key", () => {
  const a = shuffledOrder(4, "f1|d");
  assert.deepEqual([...a].sort(), [0, 1, 2, 3]);
  assert.deepEqual(shuffledOrder(4, "f1|d"), a);
});

test("streaks and points", () => {
  const ans = (day, ok, fanId = "f") => ({ fanId, day, qid: day, choice: 0, ok, at: day });
  const days = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07"];
  const list = days.map((d) => ans(d, true));
  assert.equal(streakOf(list, "f", "2026-12-07"), 7);
  assert.equal(streakOf(list, "f", "2026-12-08"), 7);
  assert.equal(streakOf(list, "f", "2026-12-09"), 0);
  assert.equal(pointsFor(list, list[6]), 15);
  assert.equal(pointsFor(list, list[5]), 10);
  const broken = [...list.slice(0, 3), ans("2026-12-04", false), ...list.slice(4)];
  assert.equal(streakOf(broken, "f", "2026-12-07"), 3);
  assert.equal(pointsFor(broken, broken[3]), 0);
  const t = quizTable([...list, ans("2026-12-07", true, "g")]);
  assert.equal(t[0].fanId, "f");
  assert.equal(t[0].points, 75);
  assert.equal(quizTable(list, "2026-12-07")[0].points, 15);
});
