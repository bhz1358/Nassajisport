import test from "node:test";
import assert from "node:assert/strict";
import { barMatch, timeLeft } from "../lib/club-match.ts";
import { splitMenu } from "../lib/menus.ts";
import { HOME_TEAM } from "../lib/site.ts";

const now = Date.parse("2026-12-26T12:00:00Z");
const at = (h) => new Date(now + h * 3_600_000).toISOString();
const f = (h, status, more = {}) => ({ date: at(h), home: HOME_TEAM, away: "سایپا", status, ...more });
const pick = (...fixtures) => barMatch({ fixtures }, now);

test("match bar: live first, a result for two days, then the next match", () => {
  const live = f(-1, "live"), done = f(-20, "finished"), next = f(100, "scheduled");
  assert.equal(pick(done, next, live), live);
  assert.equal(pick(done, next), done);
  assert.equal(pick(f(-60, "finished"), next), next);
  assert.equal(pick(done, f(20, "scheduled")).status, "scheduled"); // the next one is within a day
  assert.equal(pick(f(-30, "finished"), done), done); // the newer of two results
  assert.equal(pick({ ...live, home: "سپاهان" }), undefined); // other clubs' matches
  assert.equal(pick(), undefined);
});

test("time left", () => {
  assert.deepEqual(timeLeft(at(102.5), now), { days: 4, hours: 6, minutes: 30 });
  assert.deepEqual(timeLeft(at(0.01), now), { days: 0, hours: 0, minutes: 1 });
  assert.equal(timeLeft(at(0), now), undefined);
});

test("the panel's menu: main pages in the header, the rest under «بیشتر», nothing lost", () => {
  const item = (href, children) => ({ label: href || "x", href, ...(children ? { children } : {}) });
  const menu = [item("/"), item("/category/news/"), item("/league/"), item("/quiz/"), item("/team/", [item("/category/youth/")]), item("", [item("/a/"), item("/b/")])];
  const { main, more } = splitMenu(menu);
  assert.deepEqual(main.map((m) => m.href), ["/", "/category/news/", "/league/", "/team/"]);
  assert.equal(main[3].children.length, 1);
  assert.deepEqual(more.map((m) => m.href), ["/quiz/", "/a/", "/b/"]);
  // A main page taken out in the panel: the next item takes its place.
  assert.deepEqual(splitMenu(menu.slice(1)).main.map((m) => m.href), ["/category/news/", "/league/", "/quiz/", "/team/"]);
  assert.deepEqual(splitMenu([]), { main: [], more: [] });
});
