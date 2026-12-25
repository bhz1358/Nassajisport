import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import ts from "typescript";
import { CLIENT_TEXTS } from "../lib/i18n/client-texts.ts";
import { localLinks, localPath, stripLang } from "../lib/i18n/config.ts";
import { DICT } from "../lib/i18n/dict.ts";
import { makeTr } from "../lib/i18n/tr.ts";
import { htmlChunks, jsonStrings, sameMarkup, sameWords, stillPersian, unfence } from "../lib/translate-text.ts";

const FA = /[\u0600-\u06ff]/;
const files = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(dir, e.name)) : /\.tsx?$/.test(e.name) ? [path.join(dir, e.name)] : []));

/** Every Persian text in the public pages: those passed to tr(), and all of them in client components. */
function collect() {
  const used = new Set();
  const client = new Set();
  for (const f of [...files("app/(site)"), ...files("app/go"), "app/not-found.tsx"]) {
    const src = fs.readFileSync(f, "utf8");
    const isClient = src.startsWith('"use client"');
    const visit = (n) => {
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) && FA.test(n.text)) {
        const call = ts.isCallExpression(n.parent) && n.parent.arguments[0] === n && /^tr(\.rich)?$/.test(n.parent.expression.getText());
        if (call) used.add(n.text);
        if (isClient && (call || DICT[n.text])) client.add(n.text);
      }
      n.forEachChild(visit);
    };
    visit(ts.createSourceFile(f, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX));
  }
  return { used, client };
}
const { used, client } = collect();

test("every text of the public pages has an English and an Arabic version", () => {
  assert.deepEqual([...used].filter((k) => !DICT[k]?.[0] || !DICT[k]?.[1]), []);
});

test("translations keep the placeholders", () => {
  const holes = (s) => (s.match(/\{\d\}/g) ?? []).sort().join();
  assert.deepEqual(Object.entries(DICT).filter(([k, [en, ar]]) => (holes(k) !== holes(en) && k !== "📅 {0} {1}، ساعت {2}") || holes(k) !== holes(ar) && k !== "📅 {0} {1}، ساعت {2}").map(([k]) => k), []);
});

test("client components get exactly the texts they use (UPDATE_TEXTS=1 rewrites the list)", () => {
  const list = [...client].sort();
  if (process.env.UPDATE_TEXTS)
    fs.writeFileSync("lib/i18n/client-texts.ts", `// Texts used in client components, sent to the browser in English and Arabic.\n// Written by: UPDATE_TEXTS=1 npm test\nexport const CLIENT_TEXTS: string[] = ${JSON.stringify(list, null, 2)};\n`);
  else assert.deepEqual([...CLIENT_TEXTS].sort(), list);
});

test("addresses in each language", () => {
  assert.equal(localPath("en", "/league/?week=3#x"), "/en/league/?week=3#x");
  assert.equal(localPath("ar", "/en/league/"), "/ar/league/");
  assert.equal(localPath("fa", "/en/"), "/");
  assert.equal(localPath("en", "/"), "/en/");
  for (const same of ["https://x.y/a", "#a", "/uploads/a.jpg", "/admin/", "//x.y/", "/story/match/1/"]) assert.equal(localPath("en", same), same);
  assert.equal(stripLang("/energy/"), "/energy/");
  assert.equal(localLinks("en", '<a class="b" href="/team/">x</a><img src="/uploads/a.jpg">'), '<a class="b" href="/en/team/">x</a><img src="/uploads/a.jpg">');
});

test("numbers, dates and scores", () => {
  const en = makeTr("en", (k) => DICT[k]?.[0]);
  const fa = makeTr("fa", () => undefined);
  assert.equal(en.score(2, 1), "2 - 1"); // home on the left
  assert.equal(fa.score(2, 1), "۱ - ۲"); // home on the right
  assert.equal(en.date("2026-12-25T12:00:00Z"), "25 December 2026");
  assert.equal(fa.date("2026-12-25T12:00:00Z"), "۴ دی ۱۴۰۵");
  assert.equal(en.avg(7.46), "7.5");
  assert.equal(fa.avg(7.46), "۷٫۵");
  assert.equal(en("هفتهٔ {0}", en.num(3)), "Week 3");
  assert.equal(en.fan("هوادار ۱۲۳۴"), "Fan 1234");
  assert.equal(en.fan("علی"), "علی");
});

test("answers of the translation service", () => {
  const html = `<p>${"الف ".repeat(900)}</p><p>${"ب ".repeat(900)}</p><p>پ</p>`;
  assert.equal(htmlChunks(html).join(""), html);
  assert.equal(htmlChunks(html).length, 2);
  assert.deepEqual(jsonStrings('Here: ["a","b"]'), ["a", "b"]);
  assert.equal(jsonStrings("no"), undefined);
  assert.equal(unfence("```html\n<p>x</p>\n```"), "<p>x</p>");
  assert.ok(sameMarkup('<p>سلام <a href="/a?x=1&amp;y=2">ب</a></p>', '<p>Hi <a href="/a?x=1&y=2">b</a></p>'));
  assert.ok(!sameMarkup('<p>x</p><img src="/1.jpg">', "<p>x</p>"));
});

test("a text handed back in Persian is not taken for a translation", () => {
  const fa = "<p>گل‌های نساجی را مهاجم این تیم به ثمر رساند و چهار پیروزی پیاپی گرفت.</p>";
  assert.equal(stillPersian("ar", fa), true);
  assert.equal(stillPersian("en", fa), true);
  assert.equal(stillPersian("ar", "<p>سجل مهاجم الفريق هدفين وفاز نساجي على ألومينيوم أراك في ملعب وطني.</p>"), false);
  assert.equal(stillPersian("en", '<p>Nassaji won 2-1. <img alt="نساجی"></p>'), false);
  assert.equal(stillPersian("ar", "رد مدرب نساجي به شايعه جدايي"), true);
  assert.equal(stillPersian("en", "2-1"), false);
});

test("each English part gets the Persian words of the same blocks", () => {
  const en = "<p>One.</p>\n<h2>Two</h2><figure><img src=\"a.jpg\"></figure><p>Three.</p>";
  const fa = "<p>یک.</p>\n<h2>دو</h2><figure><img src=\"a.jpg\"></figure><p>سه.</p>";
  const parts = htmlChunks(en, 30);
  assert.equal(parts.join(""), en);
  assert.equal(sameWords(parts, fa).join(" ").replace(/\s+/g, " "), "یک. دو سه.");
  assert.deepEqual(sameWords([en], "<p>یک.</p>"), [""]);
});
