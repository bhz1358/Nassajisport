import test from "node:test";
import assert from "node:assert/strict";
import { cleanUsername } from "../lib/owner-chat.ts";

test("Telegram usernames are read however they are written", () => {
  for (const v of ["@HaftPich", " haftpich ", "https://t.me/haftpich", "t.me/haftpich/"]) assert.equal(cleanUsername(v), "haftpich");
  for (const v of ["", "@", "ab", "نام", "a b c d", "@x;y<z>"]) assert.equal(cleanUsername(v), undefined);
});
