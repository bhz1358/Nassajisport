import assert from "node:assert/strict";
import test from "node:test";
import { addShot, isZone, penaltyStats, penaltyTable, shoot, upgradePenalty } from "../lib/penalty-rules.ts";

const seq = (...n) => () => n.shift();

test("keeper's side, height and luck decide the shot", () => {
  assert.deepEqual(shoot(3, seq(0, 0)), { keeper: 0, result: "save" });
  assert.deepEqual(shoot(3, seq(0.99, 0)), { keeper: 2, result: "goal" });
  assert.equal(shoot(0, seq(0.99, 0.1)).result, "over");
  assert.equal(shoot(0, seq(0, 0.5)).result, "save");
  assert.equal(shoot(0, seq(0, 0.7)).result, "goal");
});

test("no place in the goal is much better than another", () => {
  const N = 300;
  for (let zone = 0; zone < 6; zone++) {
    let goals = 0;
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) if (shoot(zone, seq(k / 3 + 0.01, i / N)).result === "goal") goals++;
    const { percent } = penaltyStats({ a: { shots: 3 * N, goals, last: "" } });
    assert.ok(percent >= 65 && percent <= 70, `${zone}: ${percent}`);
  }
});

test("only the six places count", () => {
  for (const z of [-1, 6, 1.5, "1", null, undefined, NaN]) assert.equal(isZone(z), false);
  assert.deepEqual(penaltyStats({}), { shots: 0, goals: 0, percent: 0 });
});

const shot = (fanId, result, at) => ({ fanId, zone: 3, keeper: 0, result, at });

test("totals grow, single shots are kept for one day", () => {
  let d = { round: 1, day: "", today: [], totals: {} };
  d = addShot(d, shot("a", "goal", "1"), "d1");
  d = addShot(d, shot("a", "save", "2"), "d1");
  assert.equal(d.today.length, 2);
  d = addShot(d, shot("b", "over", "3"), "d2");
  assert.deepEqual(d.today.map((s) => s.fanId), ["b"]);
  assert.deepEqual(d.totals, { a: { shots: 2, goals: 1, last: "1" }, b: { shots: 1, goals: 0, last: "" } });
});

test("table: points, then fewer shots, then first to score; no goal, no place", () => {
  const rows = penaltyTable({ late: { shots: 5, goals: 3, last: "9" }, many: { shots: 8, goals: 3, last: "1" }, soon: { shots: 5, goals: 3, last: "2" }, best: { shots: 9, goals: 4, last: "9" }, none: { shots: 5, goals: 0, last: "" } });
  assert.deepEqual(rows.map((r) => [r.fanId, r.points]), [["best", 40], ["soon", 30], ["late", 30], ["many", 30]]);
});

test("data of the first version is carried over", () => {
  const old = { round: 2, shots: [{ ...shot("a", "goal", "2026-12-27T10:00:00Z"), round: 1 }, { ...shot("a", "goal", "2026-12-28T10:00:00Z"), round: 2 }] };
  const d = upgradePenalty(old, (iso) => iso.slice(0, 10));
  assert.deepEqual([d.round, d.day, d.today.length, d.totals.a.shots], [2, "2026-12-28", 1, 1]);
});
