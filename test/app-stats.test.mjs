import { test } from "node:test";
import assert from "node:assert/strict";
import { applyEvents, summarize } from "../lib/app-stats.ts";

const T = Date.parse("2026-12-20T08:00:00Z");
const H = 3_600_000;
const id = (n) => String(n).padStart(32, "a");

test("counts downloads, installs, opens and active phones", () => {
  let s = { days: {}, devices: {} };
  s = applyEvents(s, [
    { e: { type: "download" }, t: T },
    { e: { type: "download" }, t: T - 24 * H },
    { e: { type: "open", id: id(1), kind: "android" }, t: T },
    { e: { type: "open", id: id(1), kind: "android" }, t: T + H },
    { e: { type: "open", id: id(2), kind: "pwa" }, t: T - 10 * 24 * H },
    { e: { type: "install", id: id(2), kind: "pwa" }, t: T - 10 * 24 * H },
  ]);
  const today = s.days["2026-12-20"];
  assert.equal(today.dl, 1);
  assert.equal(today.newA, 1);
  assert.equal(today.actA, 1);
  assert.equal(today.openA, 2);
  const sum = summarize(s, T + 2 * H);
  assert.deepEqual(sum.downloads, { total: 2, today: 1, week: 2 });
  assert.deepEqual(sum.installs, { android: 1, pwa: 1 });
  assert.deepEqual(sum.active.day, { android: 1, pwa: 0 });
  assert.deepEqual(sum.active.month, { android: 1, pwa: 1 });
  assert.equal(sum.days.length, 14);
  assert.equal(sum.days[0].day, "2026-12-20");
  // A new day: the phone counts as active again, not as a new install.
  s = applyEvents(s, [{ e: { type: "open", id: id(1), kind: "android" }, t: T + 24 * H }]);
  assert.equal(s.days["2026-12-21"].actA, 1);
  assert.equal(s.days["2026-12-21"].newA, 0);
});

test("online: seen in the last 3 minutes", async () => {
  const { seenOnline, onlineNow } = await import("../lib/app-stats.ts");
  seenOnline(id(7), "web", T);
  seenOnline(id(8), "android", T - 60_000);
  seenOnline(id(9), "pwa", T - 4 * 60_000);
  assert.deepEqual(onlineNow(T), { android: 1, pwa: 0, web: 1, total: 2 });
});
