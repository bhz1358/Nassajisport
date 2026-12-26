import test from "node:test";
import assert from "node:assert/strict";
import { hasMidnightMark, isMidnight, hasOldMark, isForSite, paragraphsToHtml, parsePost } from "../lib/telegram-parse.ts";

const post = `🔸 پیروزی ارزشمند نساجی مقابل پرسپولیس در قائمشهر

نساجی مازندران امشب در ورزشگاه وطنی با گل دیرهنگام پرسپولیس را شکست داد.
هواداران تا پایان بازی تیمشان را تشویق کردند.

#نساجی_مازندران #لیگ_برتر
🌍
🆔 @nassajisport_ir`;

test("only posts starting with ✅ go to the site", () => {
  assert.equal(isForSite("✅ تیتر\nمتن"), true);
  assert.equal(isForSite("\u200f\n ✅️تیتر"), true, "after invisible marks and spaces");
  for (const t of ["", "تیتر ✅\nمتن", "تیتر\n✅ متن", "🔸 تیتر\nمتن 🌍", "☑️ تیتر"]) assert.equal(isForSite(t), false, t);
});

test("a ✅ post: first line is the headline, the rest the text", () => {
  const p = parsePost("✅ برد نساجی در وطنی\n\nمتن اول.\n🔸 نکتهٔ دوم\n✅ نکتهٔ سوم\n\n#نساجی\n🆔 @nassajisport_ir");
  assert.deepEqual(p, { title: "برد نساجی در وطنی", paragraphs: ["متن اول.", "نکتهٔ دوم", "نکتهٔ سوم"], tags: ["نساجی"] });
  assert.equal(parsePost("✅\nتیتر در خط بعد\nمتن").title, "تیتر در خط بعد");
  const one = parsePost(`✅ نساجی امروز در قائمشهر به پیروزی رسید. ${"ادامهٔ متن خبر ".repeat(15)}`);
  assert.equal(one.title, "نساجی امروز در قائمشهر به پیروزی رسید");
  assert.equal(one.paragraphs.length, 1);
  const long = parsePost(`✅ ${"کلمه ".repeat(60)}`);
  assert.ok(long.title.length < 115 && long.title.endsWith("…"));
  assert.equal(long.paragraphs[0].split(" ").length, 60, "nothing is lost");
});

test("🎱 posts: the section's name is not taken for the headline", () => {
  const want = { title: "شبی که وطنی نخوابید", paragraphs: ["متن روایت."], tags: [] };
  for (const t of ["🎱 شبی که وطنی نخوابید\n\nمتن روایت.\n🆔 @nassajisport_ir", "🎱 روایات نیمه شب\nشبی که وطنی نخوابید\nمتن روایت.", "🎱 روایات نیمه‌شب | شبی که وطنی نخوابید 🎱\nمتن روایت.", "\u200f✅🎱 شبی که وطنی نخوابید\nمتن روایت.\n🎱"]) {
    assert.ok(isForSite(t) && isMidnight(t), t);
    assert.deepEqual(parsePost(t), want, t);
  }
  assert.deepEqual(parsePost("🎱 #روایات_نیمه_شب\nشبی که وطنی نخوابید\nمتن روایت."), { ...want, tags: ["روایات نیمه شب"] });
  assert.equal(parsePost("🎱 روایات نیمه شبانه").title, "روایات نیمه شبانه");
  assert.equal(isMidnight("✅ تیتر\nمتن 🎱"), false);
  assert.deepEqual(parsePost("روایات نیمه شب\nشبی که وطنی نخوابید\nمتن روایت. 🎱"), want, "a past post with 🎱 at its end");
});

test("the stories' usual headline counts for past posts; an editor's #admin tag is no tag", () => {
  assert.ok(hasMidnightMark("🫆 نیمه شب به وقت شهر بغلی\nمتن") && hasMidnightMark("🎱 نیمه‌ی شب به وقتِ ساعت"));
  assert.ok(!hasMidnightMark("بازی نیمه شب به وقت تهران است") && !isForSite("🫆 نیمه شب به وقت شهر بغلی"));
  assert.deepEqual(parsePost("✅ تیتر\nمتن\n#نساجی #admin13").tags, ["نساجی"]);
});

test("the old mark is still known, for posts already on the site", () => {
  assert.equal(hasOldMark(post), true, "🌍 before hashtags and the channel id");
  assert.equal(hasOldMark("🔸 تیتر\nمتن 🌍"), true, "on the last line");
  assert.equal(hasOldMark("🔸 تیتر\nمتن بدون علامت\n@nassajisport_ir"), false);
  assert.equal(hasOldMark("🌍 در اول پست\nولی آخرش نیست"), false);
});

test("headline, body, hashtags and sign-off", () => {
  const p = parsePost(post);
  assert.equal(p.title, "پیروزی ارزشمند نساجی مقابل پرسپولیس در قائمشهر");
  assert.deepEqual(p.paragraphs, ["نساجی مازندران امشب در ورزشگاه وطنی با گل دیرهنگام پرسپولیس را شکست داد.", "هواداران تا پایان بازی تیمشان را تشویق کردند."]);
  assert.deepEqual(p.tags, ["نساجی مازندران", "لیگ برتر"]);
});

test("the headline line may sit lower; without 🔸 the first line is the headline", () => {
  assert.equal(parsePost("فوری\n🔸 تیتر اصلی خبر\nمتن 🌍").title, "تیتر اصلی خبر");
  assert.equal(parsePost("⚽️ تیتر بدون الماس\nمتن 🌍").title, "تیتر بدون الماس");
});

test("paragraphs become safe HTML with links", () => {
  assert.equal(paragraphsToHtml(["الف <b>ب</b>", "لینک https://iranleague.ir/x"]), `<p>الف &lt;b&gt;ب&lt;/b&gt;</p><p>لینک <a href="https://iranleague.ir/x" target="_blank" rel="noopener">https://iranleague.ir/x</a></p>`);
});

test("network errors are explained, not just «AggregateError»", async () => {
  const { networkReason } = await import("../lib/net-tuning.ts");
  const agg = new AggregateError([Object.assign(new Error("x"), { code: "ETIMEDOUT", address: "149.154.167.220" }), Object.assign(new Error("y"), { code: "ENETUNREACH", address: "2001:67c:4e8:f004::9" })]);
  const err = Object.assign(new TypeError("fetch failed"), { cause: agg });
  assert.equal(networkReason(err), "ETIMEDOUT 149.154.167.220، ENETUNREACH 2001:67c:4e8:f004::9");
  assert.equal(networkReason(Object.assign(new TypeError("fetch failed"), { cause: Object.assign(new Error("z"), { code: "ECONNRESET" }) })), "ECONNRESET");
});
