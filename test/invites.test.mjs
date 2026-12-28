import assert from "node:assert/strict";
import { test } from "node:test";
import { AUTO_PER_DAY, inviteVia, noInvite, onlyThisFan, planInvites, smsTitle } from "../lib/invite-plan.ts";

const can = { bale: true, telegram: true, sms: true };
const fan = (id, more) => ({ id, firstName: "علی", lastName: "رضایی", ...more });
const fans = [
  fan("b", { baleId: 1, tgId: 2, sms: true }), fan("t", { tgChat: 3, sms: true }), fan("s", { sms: true }),
  fan("host", { baleId: 9 }), fan("off", { baleId: 4, remind: false }), fan("blocked", { baleId: 5, blocked: true }),
  { id: "half", baleId: 6 }, fan("none", {}),
];

test("each fan is reached once, where they signed up", () => {
  assert.deepEqual(planInvites(fans, "all", { can, host: "host", invited: [] }), { bale: ["b"], telegram: ["t"], sms: ["s"] });
  assert.equal(inviteVia(fans[0], { ...can, bale: false }), "telegram");
  assert.equal(inviteVia(fans[2], { ...can, sms: false }), undefined);
});

test("opted-out, blocked, unfinished and unreachable fans get nothing, even when picked", () => {
  assert.deepEqual(["off", "blocked", "half", "none"].map((id) => noInvite(fans.find((f) => f.id === id), can)), ["off", "blocked", "incomplete", "unreachable"]);
  assert.deepEqual(planInvites(fans, ["off", "blocked", "half", "none", "s"], { can, host: "host", invited: [] }), { bale: [], telegram: [], sms: ["s"] });
});

test("nobody is invited to a room twice, and automatic ones have a daily limit", () => {
  assert.deepEqual(planInvites(fans, "all", { can, host: "host", invited: ["b", "s"] }), { bale: [], telegram: ["t"], sms: [] });
  const auto = { day: "x", n: { b: AUTO_PER_DAY, t: AUTO_PER_DAY - 1 } };
  assert.deepEqual(planInvites(fans, "all", { can, host: "host", invited: [], auto }), { bale: [], telegram: ["t"], sms: ["s"] });
});

test("the title stays one pattern variable", () => assert.equal(smsTitle("بازی؛ نظر; شما"), "بازی، نظر، شما"));

test("one fan's trouble doesn't stop the others; a channel's does", () => {
  for (const e of ["هوادار ربات بله را بسته است.", "تلگرام خطا داد: Forbidden: bot was blocked by the user", "شماره در لیست سیاه مخابرات است یا اطلاعات درست نیست (RetStatus 35)"]) assert.ok(onlyThisFan(e));
  for (const e of ["اعتبار پنل پیامک کافی نیست (Value 2)", "شمارهٔ پترن (bodyId) درست نیست یا هنوز تأیید نشده است", "نشانی (IP) سرور در ملی پیامک بسته شده است", "اتصال به بله برقرار نشد (timeout)."]) assert.ok(!onlyThisFan(e));
});
