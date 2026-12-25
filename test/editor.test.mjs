import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { embedUrl } from "../lib/embed-url.ts";
import { fixInlineColors, keptHighlight, readableTextColor } from "../lib/content-colors.ts";
import { sanitizeHtml } from "../lib/sanitize.ts";

test("video page addresses become players the sanitizer keeps", () => {
  const aparat = "https://www.aparat.com/video/video/embed/videohash/abC12/vt/frame";
  assert.equal(embedUrl("https://www.aparat.com/v/abC12?t=3"), aparat);
  assert.equal(embedUrl("aparat.com/v/abC12"), aparat);
  assert.equal(embedUrl(`<div><script src="https://www.aparat.com/embed/abC12?data[rnddiv]=1"></script></div>`), aparat);
  for (const u of ["https://youtu.be/dQw4w9WgXcQ?si=x", "https://www.youtube.com/watch?v=dQw4w9WgXcQ", "https://m.youtube.com/shorts/dQw4w9WgXcQ"]) assert.equal(embedUrl(u), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
  for (const u of [aparat, embedUrl("https://youtu.be/dQw4w9WgXcQ"), embedUrl("https://vimeo.com/12345")]) assert.match(sanitizeHtml(`<iframe src="${u}"></iframe>`), /<iframe src=/);
  for (const u of ["", "https://example.com/v/abc", "javascript:alert(1)", "https://aparat.com.evil.io/v/abc"]) assert.equal(embedUrl(u), undefined, u);
});

const src = fs.readFileSync(new URL("../app/admin/rich-editor.tsx", import.meta.url), "utf8");
const css = fs.readFileSync(new URL("../app/editor-fonts.css", import.meta.url), "utf8");
const colors = (name) => [...src.split(`const ${name} = [`)[1].split("\n];")[0].matchAll(/#[0-9a-f]{6}/g)].map((m) => m[0]);

test("what the editor offers survives saving", () => {
  for (const c of colors("TEXT_COLORS")) {
    assert.equal(readableTextColor(c), c);
    assert.equal(fixInlineColors(sanitizeHtml(`<font color="${c}">x</font>`)), `<font color="${c}">x</font>`);
  }
  for (const c of colors("HIGHLIGHTS")) {
    assert.ok(keptHighlight(c), c);
    const once = fixInlineColors(`<span style="background-color: ${c}">x</span>`);
    assert.match(once, /background-color.*; color: #(1a1a1a|ffffff)/);
    assert.equal(fixInlineColors(once), once);
  }
  for (const [, font] of src.matchAll(/^  "(ed-[a-z]+), /gm)) assert.ok(css.includes(`font-family: "${font}"`), font);
  for (const [, size] of src.matchAll(/var\((--ed-size-\d)\)/g)) assert.ok(css.includes(`${size}:`), size);
  const styled = `<span style="font-family: ed-lalezar, Vazirmatn; font-size: var(--ed-size-6); color: #e5383b">x</span>`;
  assert.equal(fixInlineColors(sanitizeHtml(styled)), styled);
  for (const [, file] of css.matchAll(/url\("([^"]+)"\)/g)) assert.ok(fs.existsSync(new URL(`../public${file}`, import.meta.url)), file);
});

test("a picked colour is made readable; greys are the theme's", () => {
  for (const c of ["#00008b", "#300000", "#fff2a8", "#ccffcc"]) {
    const r = readableTextColor(c);
    assert.match(r, /^#[0-9a-f]{6}$/);
    assert.equal(fixInlineColors(`<font color="${r}">x</font>`), `<font color="${r}">x</font>`);
  }
  for (const c of ["#000000", "#ffffff", "#888888"]) assert.equal(readableTextColor(c), undefined);
});
