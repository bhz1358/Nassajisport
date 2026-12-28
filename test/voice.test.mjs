import assert from "node:assert/strict";
import crypto from "node:crypto";
import fs from "node:fs";
import test from "node:test";
import { DICT } from "../lib/i18n/dict.ts";
import { castVote, chatProblem, closeReason, HOST_GONE_MS, joinClaims, liveToken, mayEnter, permissionOf, ROOM_MAX_MS, roleIn, shownOf, titleProblem } from "../lib/voice-rules.ts";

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
  assert.equal(closeReason(room, true, Date.parse(room.at) + ROOM_MAX_MS + 1), "time");
});

test("room titles: no links, no swearing", () => {
  assert.equal(titleProblem("تحلیل بازی امشب"), undefined);
  for (const bad of ["ab", "بیا t.me/abc", "کانال @abc", "بی‌شرف‌ها", "x".repeat(61)]) assert.ok(titleProblem(bad), bad);
});

test("everything the rooms say has an English and an Arabic version", () => {
  const src = ["lib/voice.ts", "lib/voice-chat.ts", "lib/voice-rules.ts", ...["live.ts", "VoiceBar.tsx", "lobby.tsx", "page.tsx", "[id]/page.tsx", "[id]/Room.tsx", "[id]/InviteSheet.tsx", "[id]/Clock.tsx", "[id]/Chat.tsx"].map((f) => `app/(site)/rooms/${f}`)].map((f) => fs.readFileSync(f, "utf8").replace(/^\s*(\/\/|\/?\*).*$/gm, "")).join("\n");
  const missing = [...src.matchAll(/"([^"\n]*[\u0600-\u06ff][^"\n]*)"/g)].map((m) => m[1]).filter((k) => k !== "؟" && k !== "، " && !DICT[k]);
  assert.deepEqual([...new Set(missing)], []);
});
