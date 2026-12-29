import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { DICT } from "../lib/i18n/dict.ts";
import { warnMark } from "../lib/voice-limits.ts";
import { aboutProblem, castVote, chatProblem, pollProblem, shownPoll, closeReason, HOST_GONE_MS, joinClaims, liveToken, mayEnter, permissionOf, LIMIT, roleIn, shownOf, titleProblem } from "../lib/voice-rules.ts";

const read = (t) => JSON.parse(Buffer.from(t.split(".")[1], "base64url"));
const room = { id: "r1", title: "بعد از بازی", host: "a", speakers: ["b"], out: [], at: "2026-12-27T18:00:00.000Z", hostSeen: "2026-12-27T18:10:00.000Z", peak: 3 };

test("roles: the host, those allowed to speak, everyone else listens", () => {
  assert.deepEqual(["a", "b", "c"].map((id) => roleIn(room, id)), ["host", "speaker", "listener"]);
});

test("a room for invited fans: its host, the invited, and those with the link", () => {
  const closed = { ...room, key: "secret", let: ["c"] };
  assert.deepEqual([mayEnter(closed, "a"), mayEnter(closed, "c"), mayEnter(closed, "d", "secret")], [true, true, true]);
  assert.deepEqual([mayEnter(closed, "d"), mayEnter(closed, "d", ""), mayEnter(closed, "d", "old"), mayEnter(closed, undefined)], [false, false, false, false]);
  assert.equal(mayEnter(room, "d"), true, "without a key every fan may come in");
});

test("votes: one for each fan, changed or taken back; only the numbers are shown", () => {
  let votes = castVote(undefined, "b", "c", 1);
  votes = castVote(castVote(votes, "b", "d", -1), "b", "e", 1);
  assert.deepEqual(shownOf({ votes, spoke: { b: 90 } }, "b"), { spoke: "90", up: "2", down: "1" });
  votes = castVote(castVote(votes, "b", "c", -1), "b", "e", 0);
  assert.deepEqual(shownOf({ votes }, "b"), { spoke: "", up: "", down: "2" });
  assert.deepEqual(shownOf({ votes }, "a"), { spoke: "", up: "", down: "" });
});

test("the written chat: no swearing, links, usernames or phone numbers", () => {
  for (const ok of ["نساجی امشب عالی بود!", "۳ بر ۱ می‌بریم، هفتهٔ ۱۸", "سال ۱۴۰۵ سال ماست 💚"]) assert.equal(chatProblem(ok), undefined, ok);
  for (const bad of ["", "بی‌شرف", "بیا t.me/abc", "کانال @abc", "شماره‌ام ۰۹۱۱ ۲۳۴ ۵۶۷۸", "x".repeat(201)]) assert.ok(chatProblem(bad), bad);
});

test("the topic of a room: free text, but no links, numbers or swearing", () => {
  for (const ok of ["", "دربارهٔ تعویض‌های دقیقهٔ ۷۰ و ترکیب هفتهٔ بعد", "x".repeat(300)]) assert.equal(aboutProblem(ok), undefined);
  for (const bad of ["بی‌شرف", "کانال @abc", "۰۹۱۱ ۲۳۴ ۵۶۷۸", "x".repeat(301)]) assert.ok(aboutProblem(bad), bad);
});

test("a poll: two to six different answers, and only numbers are shown", () => {
  assert.equal(pollProblem("بهترین بازیکن امشب؟", ["علیرضا", "هومن"]), undefined);
  assert.equal(pollProblem("نتیجهٔ بازی بعد؟", ["۲-۱", "۱-۱", "۰-۱"]), undefined);
  for (const [q, o] of [["؟", ["a", "b"]], ["سؤال من", ["a"]], ["سؤال من", ["a", "a"]], ["سؤال من", [..."abcdefg"]], ["سؤال من", ["a", "x".repeat(51)]], ["سؤال من", ["a", "@abc"]], ["بی‌شرف کیست", ["a", "b"]]]) assert.ok(pollProblem(q, o), q + o);
  const shown = shownPoll({ id: "p", q: "?", options: ["a", "b", "c"], votes: { x: 0, y: 2, z: 2 } });
  assert.deepEqual(shown, { id: "p", q: "?", options: ["a", "b", "c"], counts: [1, 0, 2], closed: false });
  assert.equal(shownPoll(undefined), null);
});

test("a listener's token can't publish; a speaker's only the microphone, only in this room", () => {
  const fan = { id: "c", name: "نگار" };
  const l = joinClaims("r1", fan, "listener").video;
  assert.equal(l.canPublish, false);
  assert.equal(l.room, "r1");
  const s = joinClaims("r1", fan, "speaker").video;
  assert.deepEqual([s.canPublish, s.canPublishSources, s.canPublishData], [true, ["microphone"], false]);
  for (const v of [l, s]) assert.ok(!v.roomAdmin && !v.roomCreate && !v.roomList);
  assert.equal(permissionOf("listener").canPublish, false);
  assert.ok(!JSON.stringify(joinClaims("r1", { ...fan, phone: "09110000000" }, "listener")).includes("0911"), "the phone never leaves the site");
});

test("tokens are signed and expire", () => {
  const t = liveToken("key", "secret", { sub: "a" }, 60, 1_000_000);
  const [h, b, sig] = t.split(".");
  assert.equal(sig, crypto.createHmac("sha256", "secret").update(`${h}.${b}`).digest("base64url"));
  assert.deepEqual(read(t), { iss: "key", nbf: 990, exp: 1060, sub: "a" });
});

test("a room closes when the host stays away or after its longest time", () => {
  const seen = Date.parse(room.hostSeen);
  assert.equal(closeReason(room, false, seen + HOST_GONE_MS - 1), undefined);
  assert.equal(closeReason(room, false, seen + HOST_GONE_MS + 1), "empty");
  assert.equal(closeReason(room, true, seen + HOST_GONE_MS + 1), undefined);
  assert.equal(closeReason(room, true, Date.parse(room.at) + LIMIT.minutes * 60_000), "time");
  assert.equal(closeReason({ ...room, minutes: 30 }, true, Date.parse(room.at) + 30 * 60_000 - 1), undefined);
  assert.equal(closeReason({ ...room, minutes: 30 }, true, Date.parse(room.at) + 30 * 60_000), "time");
  assert.equal(closeReason({ ...room, minutes: 0 }, true, Date.parse(room.at) + 9e9), undefined, "0 minutes: no end");
  assert.equal(closeReason({ ...room, minutes: 0 }, false, Date.parse(room.at) + 9e9), "empty");
});

test("reminders 15, 10 and 5 minutes before the end, not before a short room has begun", () => {
  const m = 60_000;
  assert.deepEqual([16, 15, 11, 10, 6, 5, 1, 0].map((l) => warnMark(l * m, 60 * m)), [0, 15, 15, 10, 10, 5, 5, 0]);
  assert.deepEqual([15, 10, 4].map((l) => warnMark(l * m, 15 * m)), [0, 10, 5]);
  assert.deepEqual([10, 5].map((l) => warnMark(l * m, 10 * m)), [0, 5]);
});

test("room titles: no links, no swearing", () => {
  assert.equal(titleProblem("تحلیل بازی امشب"), undefined);
  for (const bad of ["ab", "بیا t.me/abc", "کانال @abc", "بی‌شرف‌ها", "x".repeat(61)]) assert.ok(titleProblem(bad), bad);
});

test("everything the rooms say has an English and an Arabic version", () => {
  const src = ["lib/voice.ts", "lib/voice-chat.ts", "lib/voice-rules.ts", ...["live.ts", "VoiceBar.tsx", "lobby.tsx", "TimeLeft.tsx", "page.tsx", "[id]/page.tsx", "[id]/Room.tsx", "[id]/InviteSheet.tsx", "[id]/Clock.tsx", "[id]/Chat.tsx"].map((f) => `app/(site)/rooms/${f}`)].map((f) => fs.readFileSync(f, "utf8").replace(/^\s*(\/\/|\/?\*).*$/gm, "")).join("\n");
  const missing = [...src.matchAll(/"([^"\n]*[\u0600-\u06ff][^"\n]*)"/g)].map((m) => m[1]).filter((k) => k !== "؟" && k !== "، " && !DICT[k]);
  assert.deepEqual([...new Set(missing)], []);
});
