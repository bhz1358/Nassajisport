import test from "node:test";
import assert from "node:assert/strict";
import { badWord } from "../lib/bad-words.ts";
import { isExpired, matchFor, messageLength, onWall, tidyMessage, warningsOf } from "../lib/fan-wall-rules.ts";

test("swearing, insults and sexual words are refused, also in disguise", () => {
  for (const t of ["کیر", "ای ک ی ر", "ک*ی*ر", "کییییر تو این بازی", "کی‌ر", "كير", "کـیـر", "کس کش ها", "کس‌کش", "کسکشا", "مادر جنده", "بی شرف", "بی‌شرف‌ها", "بیشرفای بی غیرت", "داور بی ناموس", "احمقا", "آشغال", "ح.ر.و.م.ز.ا.د.ه", "حرومزاده", "خیلی خری تو، خر", "سکس", "FUCK you", "f u c k", "k.i.r", "koskesh", "پدر سگ", "گم شو", "خفه شو", "لاااشی"])
    assert.ok(badWord(t), t);
});

test("ordinary messages pass", () => {
  for (const t of [
    "هیچ کس به اندازهٔ شما برای ما عزیز نیست", "هر کس کشورش را دوست دارد", "همه کس کشیده شد سمت وطنی", "خرید بازیکن خوب بود", "درود از خرم آباد و خرمشهر", "کسری طاهری بهترینه",
    "سکسکه‌ام گرفت از هیجان", "دنیا را اشغال کردید", "نفهمیدم چطور گذشت", "کی رفت و کی ماند", "با کی رقابت دارید؟", "تا کنون بهترین بودید", "پستچی خبر برد آورد", "کسب سه امتیاز مبارک", "باشگاه بازیکن می‌خره", "بی وجود شما وطنی خالیه", "hamle kon nassaji", "شیرین کاشتید",
    "لختی درنگ", "آخر بازی گل زدید", "عاشقتونم ❤️ بجنگید!", "پیروزی حق ماست؛ با تمام توان بجنگید", "دقیقه ۹۰ هم کنارتون هستیم", "کنار تیمیم تا آخر", "جان مازندران", "گام به گام تا قهرمانی", "گامی دیگر", "Go Nassaji, class act", "دکتر دقیقی دمت گرم", "همه‌ی شهر پشت شماست", "شب‌ها به گاه بازی", "انیس دل ما", "کسالت بازیکن رفع شود",
  ])
    assert.equal(badWord(t), undefined, `${t} → ${badWord(t)}`);
});

test("length as people count it", () => {
  assert.equal(tidyMessage("  سلام \n\n  تیم  "), "سلام تیم");
  assert.equal(messageLength("❤️‍🔥👨‍👩‍👧 تیم"), 6);
});

test("links, numbers and ids are pointed out to the editor", () => {
  assert.deepEqual(warningsOf("بیا example.ir یا ۰۹۱۲ ۳۴۵ ۶۷۸۹ @someone"), ["لینک", "شماره", "آیدی"]);
  assert.deepEqual(warningsOf("بازی ۹۰ دقیقه است، ۳ بر ۲ ببرید"), []);
});

const now = Date.parse("2026-12-26T12:00:00Z");
const fx = { round: 18, home: "نساجی مازندران", away: "سپاهان", date: "2026-12-30T14:00:00Z", status: "scheduled" };
const msg = { id: "a", fanId: "f", name: "ن", to: "team", text: "x", at: "2026-12-26T10:00:00Z", status: "published", match: matchFor(fx, now) };

test("a message stays until its match is over, also a postponed one; without a match two weeks", () => {
  assert.equal(msg.match.key, "18|نساجی مازندران|سپاهان");
  assert.ok(onWall(msg, [fx], now));
  assert.ok(onWall(msg, [{ ...fx, status: "live" }], Date.parse("2026-12-30T15:00:00Z")));
  assert.ok(!onWall(msg, [{ ...fx, status: "finished" }], Date.parse("2026-12-30T16:00:00Z")));
  assert.ok(!onWall(msg, [fx], Date.parse("2027-01-01T00:00:00Z")), "a result nobody entered");
  assert.ok(onWall(msg, [{ ...fx, date: "2027-01-20T14:00:00Z" }], Date.parse("2027-01-10T00:00:00Z")), "postponed");
  assert.equal(matchFor({ ...fx, date: "2027-03-01T14:00:00Z" }, now), undefined);
  const free = { ...msg, match: undefined };
  assert.ok(onWall(free, [], now + 13 * 864e5) && !onWall(free, [], now + 15 * 864e5));
  assert.ok(!onWall({ ...msg, status: "pending" }, [fx], now));
});

test("cleaning: turned-down ones after a week, the rest after the season unless chosen", () => {
  assert.ok(!isExpired({ ...msg, status: "rejected", reviewedAt: msg.at }, now + 5 * 864e5));
  assert.ok(isExpired({ ...msg, status: "rejected", reviewedAt: msg.at }, now + 8 * 864e5));
  assert.ok(!isExpired(msg, Date.parse("2027-06-20T00:00:00Z")));
  assert.ok(isExpired(msg, Date.parse("2027-07-02T00:00:00Z")));
  assert.ok(!isExpired({ ...msg, star: true }, Date.parse("2028-01-01T00:00:00Z")));
  assert.ok(!isExpired({ ...msg, status: "pending" }, Date.parse("2028-01-01T00:00:00Z")), "nothing unread is deleted");
});
