import test from "node:test";
import assert from "node:assert/strict";
import { fold, latin, matchName, matchPerson, parseTsv, similarity } from "../lib/sheet-ocr.ts";

test("letters typed different ways compare equal", () => {
  assert.equal(fold("علي‌اصغر  اعرابي"), fold("علی اصغر اعرابی"));
  assert.equal(fold("کوروش اژدهاكش"), fold("کوروش اژدهاکش"));
  assert.equal(latin("۱۴۰۵/۰۸/۳۰ ٢٣"), "1405/08/30 23");
});

test("similarity: 1 for the same, lower for OCR slips", () => {
  assert.equal(similarity("abc", "abc"), 1);
  assert.equal(similarity("", "abc"), 0);
  const s = similarity(fold("آفشین صادفی"), fold("افشین صادقی"));
  assert.ok(s > 0.7 && s < 1, String(s));
});

const SQUAD = [
  { name: "افشین صادقی", number: 8 },
  { name: "امید امیری", number: 22 },
  { name: "امید فهمی", number: 18 },
  { name: "علی نصیری", number: 24 },
];

test("an OCR slip becomes the known name", () => {
  assert.deepEqual(matchName({ number: 8, name: "آفشین صادقی" }, SQUAD), { name: "افشین صادقی", sure: true });
  assert.deepEqual(matchName({ number: 22, name: "امیدامیری" }, SQUAD), { name: "امید امیری", sure: true });
  // The shirt number helps a badly read name.
  assert.deepEqual(matchName({ number: 18, name: "مید فیمی" }, SQUAD), { name: "امید فهمی", sure: true });
});

test("an unknown name stays as read and is not sure", () => {
  const m = matchName({ number: 5, name: "بهروز نوروزی فرد" }, SQUAD);
  assert.equal(m.sure, false);
  assert.equal(m.name, "بهروز نوروزی فرد");
  assert.equal(matchPerson("پیروز قربانی", ["پیروز قربانی", "سعید دقیقی"]).sure, true);
  assert.equal(matchPerson("محمد رضایی", ["سعید دقیقی"]).sure, false);
});

test("Tesseract TSV: word rows only", () => {
  const tsv = [
    "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext",
    "1\t1\t0\t0\t0\t0\t0\t0\t100\t50\t-1\t",
    "5\t1\t1\t1\t1\t1\t60\t10\t30\t20\t91.5\tافشین",
    "5\t1\t1\t1\t1\t2\t20\t10\t35\t20\t88\tصادقی",
    "5\t1\t1\t1\t1\t3\t5\t10\t5\t20\t10\t ",
  ].join("\n");
  assert.deepEqual(parseTsv(tsv), [
    { text: "افشین", x: 60, y: 10, w: 30, h: 20, conf: 91.5 },
    { text: "صادقی", x: 20, y: 10, w: 35, h: 20, conf: 88 },
  ]);
});
