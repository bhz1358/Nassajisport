import test from "node:test";
import assert from "node:assert/strict";
import { readLineupText } from "../lib/lineup-text.ts";
import { goalStep, goalText } from "../lib/goal-watch.ts";
import { noticesAfter } from "../lib/notices.ts";

const T = "نساجی مازندران";
const read = (t, home = T, away = "پرسپولیس") => readLineupText(t, home, away, T);
const names = (l) => l.map((p) => p.name);

test("line-ups as lists, one player per line, for both teams", () => {
  const r = read(`🔴 ترکیب نساجی برای دیدار با پرسپولیس اعلام شد
هفته ۱۴ لیگ برتر

1️⃣ علیرضا جعفرپور
۲. ابوالفضل کوهی
9 - جواد آقایی پور (C)

ذخیره‌ها: امید فهمی، فردین نجفی و هومن ربیع‌زاده
سرمربی: سعید دقیقی

ترکیب پرسپولیس:
محمد خلیفه، علی رضایی ۴، رضا جبیره
🏟 ورزشگاه: شهید وطنی
داور وسط: امیر عرب براقی
#ترکیب #نساجی #لیگ_برتر
@nassajisport_ir`);
  assert.deepEqual(r.home.starters, [{ number: 1, name: "علیرضا جعفرپور" }, { number: 2, name: "ابوالفضل کوهی" }, { number: 9, name: "جواد آقایی پور" }]);
  assert.deepEqual(names(r.home.subs), ["امید فهمی", "فردین نجفی", "هومن ربیع‌زاده"]);
  assert.deepEqual(r.home.staff, [{ role: "سرمربی", name: "سعید دقیقی" }]);
  assert.deepEqual(r.away.starters, [{ name: "محمد خلیفه" }, { number: 4, name: "علی رضایی" }, { name: "رضا جبیره" }]);
  assert.equal(r.venue, "ورزشگاه شهید وطنی");
  assert.deepEqual(r.officials, [{ role: "داور وسط", name: "امیر عرب براقی" }]);
  assert.equal(r.round, 14);
});

test("lines of the team by position; away; a short team name isn't found inside others", () => {
  const r = read(`#ترکیب نساجی
دروازه‌بان: علیرضا جعفرپور
مدافعان: ابوالفضل کوهی - هومن ربیع‌زاده
مهاجم: امیر گلی`, "گل گهر", T);
  assert.deepEqual(names(r.away.starters), ["علیرضا جعفرپور", "ابوالفضل کوهی", "هومن ربیع‌زاده", "امیر گلی"]);
  assert.equal(r.home.starters.length, 0);
});

test("a caption without names gives no players", () => {
  const r = read("ترکیب رسمی نساجی مقابل پرسپولیس\nبازی ساعت ۱۶ آغاز می‌شود\nهمراه ما باشید #ترکیب");
  assert.equal(r.home.starters.length + r.away.starters.length, 0);
});

const kick = Date.parse("2026-12-26T12:30:00Z");
const at = (m) => kick + m * 60_000;
const f = (h, a, status = "live", minute) => ({ date: new Date(kick).toISOString(), home: "ملوان", away: T, round: 15, status, ...(h == null ? {} : { homeScore: h, awayScore: a }), ...(minute ? { minute } : {}) });

test("each goal is news once, for Nassaji and against it", () => {
  let s = goalStep(undefined, f(null, null, "scheduled"), T, at(-5)).state;
  let r = goalStep(s, f(0, 0), T, at(3));
  assert.equal(r.news, undefined);
  r = goalStep(r.state, f(0, 1, "live", 23), T, at(24));
  assert.deepEqual(r.news, { scored: 1, conceded: 0, ours: 1, theirs: 0 });
  assert.deepEqual(goalText(r.news, f(0, 1, "live", 23)), { title: "⚽ نساجی گل زد!", body: "نتیجه: ملوان ۰، نساجی مازندران ۱ (دقیقهٔ ۲۳)" });
  assert.equal(goalStep(r.state, f(0, 1), T, at(25)).news, undefined);
  r = goalStep(r.state, f(1, 1), T, at(60));
  assert.equal(goalText(r.news, f(1, 1)).title, "🥅 نساجی گل خورد");
  r = goalStep(r.state, f(1, 2, "finished"), T, at(110));
  assert.equal(r.news.scored, 1, "a goal just before the whistle");
});

test("a goal taken back; a slip of the feed; old and far matches", () => {
  const s = { ours: 1, theirs: 0 };
  const low = goalStep(s, f(0, 0), T, at(30));
  assert.equal(low.corrected, undefined);
  assert.equal(goalStep(low.state, f(0, 1), T, at(31)).news, undefined, "back again: no second notice");
  const back = goalStep(low.state, f(0, 0), T, at(34));
  assert.equal(back.corrected, true);
  assert.equal(goalStep(back.state, f(0, 1), T, at(50)).news.scored, 1);
  assert.equal(goalStep(undefined, f(1, 2), T, at(70)).news, undefined, "first seen late");
  assert.equal(goalStep({ ours: 0, theirs: 0 }, f(3, 0, "finished"), T, at(3000)).news, undefined, "result edited days later");
});

test("a goal notice past its time is not delivered", () => {
  const n = { id: 5, title: "گل", body: "", at: new Date(at(20)).toISOString(), until: new Date(at(240)).toISOString() };
  assert.equal(noticesAfter([n], 4, at(100)).notices.length, 1);
  assert.equal(noticesAfter([n], 4, at(300)).notices.length, 0);
});
