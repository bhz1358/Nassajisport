import { test } from "node:test";
import assert from "node:assert/strict";
import { noticesAfter, noticeUrl } from "../lib/notices.ts";

const now = Date.parse("2026-12-22T10:00:00Z");
const at = (h) => new Date(now - h * 3_600_000).toISOString();
const list = [
  { id: 3, title: "t3", body: "b3", at: at(1) },
  { id: 2, title: "t2", body: "b2", url: "/league/", at: at(2) },
  { id: 1, title: "t1", body: "b1", at: at(72) },
];

test("a new phone only learns the newest id", () => {
  assert.deepEqual(noticesAfter(list, -1, now), { latest: 3, notices: [] });
  assert.deepEqual(noticesAfter([], -1, now), { latest: 0, notices: [] });
});

test("newer, recent messages, oldest first", () => {
  const r = noticesAfter(list, 0, now);
  assert.equal(r.latest, 3);
  assert.deepEqual(r.notices.map((n) => n.id), [2, 3]); // 1 is older than two days
  assert.deepEqual(noticesAfter(list, 3, now).notices, []);
});

test("links stay on the site", () => {
  const site = "https://nassajisport.com";
  assert.equal(noticeUrl("/league/", site), "/league/");
  assert.equal(noticeUrl("https://www.nassajisport.com/team/?a=1", site), "/team/?a=1");
  assert.equal(noticeUrl("https://evil.com/", site), undefined);
  assert.equal(noticeUrl("//evil.com/", site), undefined);
  assert.equal(noticeUrl("javascript:alert(1)", site), undefined);
});
