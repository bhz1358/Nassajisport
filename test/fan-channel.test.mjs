import test from "node:test";
import assert from "node:assert/strict";
import { channelText, FAN_TAG, findReport, readCredit } from "../lib/fan-channel.ts";
import { isForSite, parsePost } from "../lib/telegram-parse.ts";

const r = { title: "تشویق هواداران 🌍", text: "ورزشگاه پر بود.\n\nصدای تشویق قطع نشد.", fanName: "علی رضایی" };

test("a fan report survives the way to the channel and back", () => {
  const text = channelText(r, true);
  assert.ok(isForSite(text));
  const p = parsePost(text);
  assert.equal(p.title, "تشویق هواداران");
  assert.ok(p.tags.includes(FAN_TAG));
  assert.deepEqual(readCredit(p.paragraphs), { name: "علی رضایی", paragraphs: ["ورزشگاه پر بود.", "صدای تشویق قطع نشد."], cut: false });
});

test("a long text is cut to Telegram's limit and marked", () => {
  const long = { ...r, text: "کلمه ".repeat(900) };
  const text = channelText(long, true);
  assert.ok(text.length <= 1024 && text.length > 900, String(text.length));
  assert.equal(readCredit(parsePost(text).paragraphs).cut, true);
  assert.ok(channelText(long, false).length <= 4096);
  assert.equal(readCredit(parsePost(channelText({ ...r, text: "" }, true)).paragraphs).paragraphs.length, 0);
});

test("the report of a channel post: by file, else by title when tagged; never a rejected one", () => {
  const list = [
    { id: "a", title: "گزارش یک", status: "rejected", tg: [{ uid: "x" }] },
    { id: "b", title: "گزارش یک", status: "published" },
    { id: "c", title: "گزارش یک", status: "pending", tg: [{ uid: "y" }] },
  ];
  assert.equal(findReport(list, ["y"], "تیتر دیگر", false)?.id, "c");
  assert.equal(findReport(list, ["x"], "نام دیگر", true), undefined);
  assert.equal(findReport(list, [], "گزارش  یک", true)?.id, "c");
  assert.equal(findReport(list, [], "گزارش یک", false), undefined, "an ordinary news post is never taken for a report");
});
