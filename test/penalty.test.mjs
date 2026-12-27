import assert from "node:assert/strict";
import test from "node:test";
import { isZone, penaltyStats, shoot } from "../lib/penalty-rules.ts";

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
    const shots = [];
    for (let k = 0; k < 3; k++) for (let i = 0; i < N; i++) shots.push(shoot(zone, seq(k / 3 + 0.01, i / N)));
    const { percent } = penaltyStats(shots);
    assert.ok(percent >= 65 && percent <= 70, `${zone}: ${percent}`);
  }
});

test("only the six places count", () => {
  for (const z of [-1, 6, 1.5, "1", null, undefined, NaN]) assert.equal(isZone(z), false);
  assert.deepEqual(penaltyStats([]), { shots: 0, goals: 0, percent: 0 });
});
