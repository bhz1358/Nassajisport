import test from "node:test";
import assert from "node:assert/strict";
import { cleanUsername, wantsRooms } from "../lib/owner-chat.ts";

test("Telegram usernames are read however they are written", () => {
  for (const v of ["@HaftPich", " haftpich ", "https://t.me/haftpich", "t.me/haftpich/"]) assert.equal(cleanUsername(v), "haftpich");
  for (const v of ["", "@", "ab", "نام", "a b c d", "@x;y<z>"]) assert.equal(cleanUsername(v), undefined);
});

test("requests for voice rooms go to the first two people, and to others only when switched on", () => {
  const p = (username, rooms) => wantsRooms({ username, queue: [], rooms });
  assert.deepEqual([p("behzadghodsi"), p("haftpich"), p("haftpich", false), p("other"), p("other", true)], [true, true, false, false, true]);
});
