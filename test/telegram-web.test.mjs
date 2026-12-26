import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { channelName, parseWebPage, webText } from "../lib/telegram-web.ts";

test("reads posts from a real t.me/s page (saved copy)", () => {
  const html = fs.readFileSync(new URL("./fixtures/tme-durov.html", import.meta.url), "utf8");
  const posts = parseWebPage(html);
  assert.equal(posts.length, 3);
  assert.ok(posts.every((p) => p.id > 0 && !Number.isNaN(Date.parse(p.date))));
  assert.ok(posts.some((p) => p.photos.length && p.photos[0].startsWith("https://")), "photo addresses");
  assert.ok(posts.some((p) => p.text.includes("Designers × AI")), "text with emoji and line breaks");
  assert.ok(!posts.some((p) => /<[a-z]/i.test(p.text)), "no tags left in text");
});

test("a reply is read by its own text, not the post it answers", () => {
  const html = `<div class="tgme_widget_message_wrap"><div data-post="c/5"><a class="tgme_widget_message_reply user" href="https://t.me/c/4"> <div class="tgme_widget_message_text js-message_reply_text"><b>🎱</b> متن پست قبلی</div> </a><div class="tgme_widget_message_text js-message_text">متن خودش</div><time datetime="2026-12-24T07:50:27+00:00"></time></div></div>`;
  assert.deepEqual(parseWebPage(html).map((p) => [p.id, p.text]), [[5, "متن خودش"]]);
});

test("message HTML to text", () => {
  const html = `<i class="emoji" style="x"><b>🔸</b></i> تیتر خبر<br/><br/>متن &quot;اول&quot; &amp; دوم&#33;<br/><b>🌍</b>`;
  assert.equal(webText(html), "🔸 تیتر خبر\n\nمتن \"اول\" & دوم!\n🌍");
});

test("channel name from any form", () => {
  for (const c of ["@nassajisport", "nassajisport", "https://t.me/nassajisport", "https://t.me/s/nassajisport/123"]) assert.equal(channelName(c), "nassajisport");
});
