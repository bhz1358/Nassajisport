// Reads a photo of the league's official match sheet ("گزارش مسابقه") with Tesseract (Persian):
// the week, match number, date, venue, officials, both teams' kit colours, starters, substitutes
// and staff. Names are then matched to the names the site already knows (the squad, earlier
// reports), which fixes most OCR slips. The result pre-fills the report editor for a check.
//
// The page is cleaned first: long horizontal and vertical runs (the table's lines) are erased,
// so Tesseract sees only the writing. Tesseract (tesseract-ocr + tesseract-ocr-fas) runs as a
// separate program; deploy/install.sh installs it.

import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";

const run = promisify(execFile);

export type OcrWord = { text: string; x: number; y: number; w: number; h: number; conf: number };
export type RawPlayer = { number?: number; name: string };
export type RawTeam = {
  team?: string;
  kit: { shirt?: string; shorts?: string; socks?: string };
  starters: RawPlayer[];
  subs: RawPlayer[];
  staff: { role: string; name: string }[];
};
export type RawSheet = {
  round?: number;
  matchNo?: number;
  /** Jalali "1405/08/30" and "16:15" as printed. */
  date?: string;
  time?: string;
  city?: string;
  venue?: string;
  weather?: string;
  officials: { role: string; name: string }[];
  home: RawTeam;
  away: RawTeam;
};

const WIDTH = 3000;

/** Is the reader installed on this server? */
export async function ocrAvailable(): Promise<boolean> {
  try {
    const { stdout, stderr } = await run("tesseract", ["--list-langs"], { timeout: 10_000 });
    return /\bfas\b/.test(stdout + stderr);
  } catch {
    return false;
  }
}

/** Grey, contrast, table lines erased; also where the page's middle divider is. */
export type CleanPage = { png: Buffer; raw: Buffer; width: number; height: number; splitX: number; lines: { right: number[]; left: number[] } };

export async function cleanPage(input: Buffer): Promise<CleanPage> {
  const base = sharp(input, { failOn: "none" }).rotate().greyscale().resize({ width: WIDTH }).normalise();
  const { data: px, info } = await base.clone().raw().toBuffer({ resolveWithObject: true });
  const W = info.width;
  const H = info.height;
  // The local background: a blur of the normalised pixels (sharp would normalise after blurring,
  // which on a clean scan stretches the blur and darkens it until thin print falls below it).
  const bg = await sharp(px, { raw: { width: W, height: H, channels: 1 } }).blur(12).raw().toBuffer();
  const ink = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i++) ink[i] = px[i] < bg[i] - 20 ? 1 : 0;

  // Table lines: runs of ink at least 120 px long (horizontal) or 60 px (vertical). The joined
  // baseline of a Persian word in large print can be that long too, so a run only counts when,
  // with its neighbours a few pixels across (a photographed line is slightly skewed) and gaps of up
  // to 30 px bridged, it is part of a much longer line: 360 px across, 180 px down. A table's lines
  // run through all its cells; a word never does.
  const runs = (along: number, across: number, at: (a: number, b: number) => number, min: number, set: (a: number, b: number) => void) => {
    for (let b = 0; b < across; b++) {
      let start = -1;
      for (let a = 0; a <= along; a++) {
        const on = a < along && at(a, b);
        if (on && start < 0) start = a;
        if (!on && start >= 0) {
          if (a - start >= min) for (let k = start; k < a; k++) set(k, b);
          start = -1;
        }
      }
    }
  };
  const hc = new Uint8Array(W * H);
  const vc = new Uint8Array(W * H);
  runs(W, H, (x, y) => ink[y * W + x], 120, (x, y) => (hc[y * W + x] = 1));
  runs(H, W, (y, x) => ink[y * W + x], 60, (y, x) => (vc[y * W + x] = 1));
  const line = new Uint8Array(W * H);
  const confirm = (c: Uint8Array, along: number, across: number, idx: (a: number, b: number) => number, long: number) => {
    for (let b = 0; b < across; b++) {
      const near = (a: number) => {
        for (let d = -3; d <= 3; d++) if (b + d >= 0 && b + d < across && c[idx(a, b + d)]) return true;
        return false;
      };
      let start = -1;
      let last = -1;
      for (let a = 0; a <= along; a++) {
        const on = a < along && near(a);
        if (on) {
          if (start < 0 || a - last > 30) {
            if (start >= 0 && last - start >= long) for (let k = start; k <= last; k++) if (c[idx(k, b)]) line[idx(k, b)] = 1;
            start = a;
          }
          last = a;
        }
      }
      if (start >= 0 && last - start >= long) for (let k = start; k <= last; k++) if (c[idx(k, b)]) line[idx(k, b)] = 1;
    }
  };
  confirm(hc, W, H, (x, y) => y * W + x, 360);
  confirm(vc, H, W, (y, x) => y * W + x, 180);
  // Per column, how much vertical line it holds: to find the middle divider.
  const colRun = new Float64Array(W);
  for (let i = 0; i < W * H; i++) if (line[i] && vc[i]) colRun[i % W]++;
  // The divider: the column (35–65 % across) with the most vertical line, smoothed over 15 px.
  let splitX = Math.round(W / 2);
  let best = -1;
  for (let x = Math.round(W * 0.35); x < W * 0.65; x++) {
    let s = 0;
    for (let k = -7; k <= 7; k++) s += colRun[x + k] ?? 0;
    if (s > best) {
      best = s;
      splitX = x;
    }
  }
  const bgFlat = await sharp(px, { raw: { width: W, height: H, channels: 1 } }).blur(25).raw().toBuffer();
  const out = Buffer.alloc(W * H, 255);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      // Grey, with uneven light evened out (pixel / local background); Tesseract binarises it.
      out[i] = Math.max(0, Math.min(255, Math.round((px[i] / Math.max(1, bgFlat[i])) * 255)));
      if (!ink[i]) continue;
      // Ink within 2 px of a line pixel is part of the line (anti-aliased, blurred edges).
      let near = false;
      for (let dy = -2; dy <= 2 && !near; dy++)
        for (let dx = -2; dx <= 2 && !near; dx++) {
          const yy = y + dy;
          const xx = x + dx;
          near = yy >= 0 && yy < H && xx >= 0 && xx < W && !!line[yy * W + xx];
        }
      if (near) out[i] = 255;
    }
  const png = await sharp(out, { raw: { width: W, height: H, channels: 1 } }).png().toBuffer();
  // Table row lines on each half: rows where much of that half is horizontal line.
  const bandLines = (x0: number, x1: number) => {
    const ys: number[] = [];
    let run: number[] = [];
    for (let y = 0; y <= H; y++) {
      let c = 0;
      if (y < H) for (let x = x0; x < x1; x++) c += line[y * W + x];
      const on = y < H && c > (x1 - x0) * 0.3;
      if (on) run.push(y);
      else if (run.length) {
        ys.push(Math.round((run[0] + run[run.length - 1]) / 2));
        run = [];
      }
    }
    // Merge lines closer than 12 px (thick or doubled lines).
    return ys.filter((y, i) => i === 0 || y - ys[i - 1] > 12);
  };
  return { png, raw: out, width: W, height: H, splitX, lines: { right: bandLines(splitX, W), left: bandLines(0, splitX) } };
}

/** Word boxes from Tesseract (Persian, page as a single column of text blocks). */
export async function ocrWords(png: Buffer, psm = 4): Promise<OcrWord[]> {
  const dir = await mkdtemp(path.join(os.tmpdir(), "sheet-"));
  try {
    const file = path.join(dir, "page.png");
    await writeFile(file, png);
    const { stdout } = await run("tesseract", [file, "stdout", "-l", "fas", "--psm", String(psm), "tsv"], { timeout: 120_000, maxBuffer: 20 * 1024 * 1024, env: { ...process.env, OMP_THREAD_LIMIT: "1" } });
    return parseTsv(stdout);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function parseTsv(tsv: string): OcrWord[] {
  const words: OcrWord[] = [];
  for (const line of tsv.split("\n").slice(1)) {
    const c = line.split("\t");
    if (c.length < 12 || c[0] !== "5") continue;
    const text = c.slice(11).join(" ").trim();
    if (!text) continue;
    words.push({ text, x: +c[6], y: +c[7], w: +c[8], h: +c[9], conf: +c[10] });
  }
  return words;
}

// ------------------------------------------------------------------ text helpers

const DIGITS: Record<string, string> = Object.fromEntries([..."۰۱۲۳۴۵۶۷۸۹"].map((d, i) => [d, String(i)]).concat([..."٠١٢٣٤٥٦٧٨٩"].map((d, i) => [d, String(i)])));
export const latin = (s: string) => s.replace(/[۰-۹٠-٩]/g, (d) => DIGITS[d]);
/** Same letters however they were typed: Arabic ي/ك, no zero-width joiners, tatweel or spaces. */
export const fold = (s: string) =>
  s
    .replace(/[يى]/g, "ی")
    .replace(/ك/g, "ک")
    .replace(/[ۀة]/g, "ه")
    .replace(/[أإآ]/g, "ا")
    .replace(/[‌‍ـً-ٟ]/g, "")
    .replace(/\s+/g, "");
const PERSIAN_WORD = /^[ء-يپچژکگی‌]{2,}$/;
const tidy = (s: string) => s.replace(/[.,:؛;'"“”«»()[\]{}|_\-–—!؟?،…/\\]+/g, "").trim();
/** Bits of the table (filled cells, headers) that Tesseract reads as words. */
const NOISE = new Set(["سس", "سسس", "سب", "سسب", "سبب", "تس", "مس", "رس", "اه", "ات", "تا", "ون", "مسی", "ثت"]);
/** Filled cells read as "سس", "سسسست", "سب"… */
const isNoise = (t: string) => NOISE.has(t) || /^س{2,}[تبحی]*$/.test(t) || /^[سبت]{2,3}$/.test(t);
const HEADER_WORDS = /^(نام|خانوادگی|خانوادگی|گل|ها|زرد|اول|دوم|قرمز|مستقیم|تعویض|ورود|خروج|پیراهن|ش|سمت|بازیکنان|رنگ|شورت|جوراب)$/;

type Row = { y: number; h: number; words: OcrWord[]; /** The best reading of the whole width (for the header). */ full?: Row };

/** Words of one column side, grouped into printed lines, each line right-to-left. */
export function rows(words: OcrWord[]): Row[] {
  const sorted = [...words].sort((a, b) => a.y + a.h / 2 - (b.y + b.h / 2));
  const hs = sorted.map((w) => w.h).sort((a, b) => a - b);
  const mid = hs[Math.floor(hs.length / 2)] || 30;
  const out: Row[] = [];
  for (const w of sorted) {
    const yc = w.y + w.h / 2;
    const r = out[out.length - 1];
    if (r && Math.abs(yc - r.y) < mid * 0.6) {
      r.words.push(w);
      r.y = (r.y * (r.words.length - 1) + yc) / r.words.length;
    } else out.push({ y: yc, h: w.h, words: [w] });
  }
  for (const r of out) r.words.sort((a, b) => b.x + b.w - (a.x + a.w));
  return out;
}
const rowText = (r: Row) => r.words.map((w) => w.text).join(" ");
const num = (t: string) => {
  const m = latin(tidy(t)).match(/^\d{1,3}$/);
  return m ? Number(m[0]) : undefined;
};

const COLORS = ["قرمز", "سفید", "آبی", "سرمه‌ای", "سرمه ای", "مشکی", "سیاه", "زرد", "سبز", "نارنجی", "زرشکی", "طوسی", "خاکستری", "بنفش", "آسمانی", "طلایی", "صورتی", "کرم", "جگری", "فیروزه‌ای", "لاجوردی", "سورمه‌ای", "قهوه‌ای", "یشمی"];
const colorOf = (t: string) => {
  const f = fold(tidy(t));
  if (f.length < 3) return undefined;
  return COLORS.find((c) => similarity(fold(c), f) >= 0.75);
};

const STAFF_ROLES = ["سرمربی", "مربی", "مربی دروازه‌بان", "مربی بدنساز", "مدیر تیم", "مدیر رسانه", "سرپرست", "پزشک", "فیزیوتراپ", "ماساژور", "تدارکات", "آنالیزور", "مترجم", "دستیار"];

/** One table row → shirt number and name (the first run of Persian words, and the number right of it). */
function playerOf(r: Row): RawPlayer | undefined {
  const ws = r.words;
  const isName = (t: string) => PERSIAN_WORD.test(t) && !isNoise(t) && !HEADER_WORDS.test(t);
  const first = ws.findIndex((w) => isName(tidy(w.text)));
  if (first < 0) return undefined;
  let number: number | undefined;
  for (let i = first - 1; i >= 0 && number === undefined; i--) {
    const n = num(ws[i].text);
    if (n !== undefined) number = n > 99 ? n % 100 : n;
  }
  const name: string[] = [];
  let edge = ws[first].x + ws[first].w;
  for (const w of ws.slice(first)) {
    if (edge - (w.x + w.w) > Math.max(w.h, 20) * 2.5) break;
    const t = tidy(w.text);
    if (isName(t)) name.push(t);
    else if (t.length > 2) break;
    edge = w.x;
    if (name.length >= 5) break;
  }
  // A name is two or more words, one of them at least three letters long.
  // (or one long word: a name read without its space).
  if (!(name.length >= 2 && name.some((n) => fold(n).length >= 3)) && !(name.length === 1 && fold(name[0]).length >= 7)) return undefined;
  // No number read (or "0"): the name alone; a known name brings its number back.
  return { ...(number ? { number } : {}), name: name.join(" ") };
}

function staffOf(r: Row): { role: string; name: string } | undefined {
  const t = r.words.map((w) => tidy(w.text)).filter((x) => x && PERSIAN_WORD.test(x) && !isNoise(x) && !HEADER_WORDS.test(x));
  if (!t.length) return undefined;
  // The role is printed right-most (first), sometimes after a stray mark or two read off the
  // margin; two-word roles ("مدیر تیم") are tried first.
  for (let at = 0; at <= Math.min(2, t.length - 1); at++)
    for (const n of [3, 2, 1]) {
      const head = t.slice(at, at + n).join(" ");
      const role = STAFF_ROLES.find((s) => fold(s) === fold(head) || (n > 1 && similarity(fold(s), fold(head)) >= 0.8));
      if (role) {
        const name = t.slice(at + n, at + n + 4).join(" ");
        return name ? { role, name } : undefined;
      }
    }
  return undefined;
}

const has = (r: Row, re: RegExp) => re.test(fold(rowText(r)));
/** Any word of the row close to one of these (OCR-tolerant keyword test). */
const near = (r: Row, words: string[], min = 0.6) =>
  r.words.some((w) => {
    const t = fold(tidy(w.text));
    return t.length >= 3 && words.some((k) => similarity(t, fold(k)) >= min);
  });
const TABLE_HEAD = ["خانوادگی", "مستقیم", "تعویض", "پیراهن", "ورود", "خروج", "شورت", "جوراب", "بازیکنان"];
/** The table's column headings (two or more of their words in a row). */
const isTableHead = (r: Row) =>
  r.words.filter((w) => {
    const t = fold(tidy(w.text));
    return t.length >= 3 && TABLE_HEAD.some((k) => similarity(t, fold(k)) >= 0.6);
  }).length >= 2;
const RE = {
  heading: /م[ی]*ز[بیپ]ان|م[ی]*هما?ن/,
  subs: /ذخ?یره|دحیره|ذخیر/,
  staff: /کاد[رهد]?فن|کادر/,
  kitHead: /رنگ/,
  tableHead: /نام|خانوادگی/,
};

function readSide(rs: Row[]): RawTeam & { headingY?: number } {
  const team: RawTeam & { headingY?: number } = { kit: {}, starters: [], subs: [], staff: [] };
  let state: "pre" | "kit" | "starters" | "subs" | "staff" = "pre";
  // Heading not read (a blurry photo): the table starts at the first of three rows in a row that
  // read as "number  name".
  const looksLikePlayer = (r?: Row) => !!r && !!playerOf(r)?.number && !r.words.some((w) => /[:：]/.test(w.text));
  const start = rs.some((r) => has(r, RE.heading)) ? -1 : rs.findIndex((r, i) => looksLikePlayer(r) && looksLikePlayer(rs[i + 1]) && looksLikePlayer(rs[i + 2]));
  if (start >= 0) team.headingY = rs[start].y - rs[start].h * 3;
  for (const [i, r] of rs.entries()) {
    if (i === start) state = "starters";
    // The sheet's footer ("p: پنالتی  o: گل به خودی", signature) ends the tables.
    if (state !== "pre" && has(r, /پنالتی|گلبهخود|امضای|مسئولبرگزاری/)) break;
    if (state === "pre") {
      if (has(r, RE.heading)) {
        state = "kit";
        team.headingY = r.y;
        const name = r.words
          .map((w) => tidy(w.text))
          .filter((t) => PERSIAN_WORD.test(t) && !/م[ی]*ز[بیپ]ان|هما?ن|بازیکنان/.test(fold(t)) && !isNoise(t));
        if (name.length) team.team = name.join(" ");
      }
      continue;
    }
    if (has(r, RE.staff) || near(r, ["کادر"], 0.7)) {
      state = "staff";
      continue;
    }
    if (isTableHead(r)) continue;
    if ((has(r, RE.subs) || near(r, ["ذخیره"], 0.5)) && state !== "staff" && !playerOf(r)) {
      state = "subs";
      continue;
    }
    // The kit colours row (before any player): the colours, never a player ("۲ قرمز قرمز").
    const rowColors = (x: Row) => x.words.map((w) => colorOf(w.text)).filter((c): c is string => !!c);
    if ((state === "kit" || state === "starters") && !team.starters.length && !has(r, RE.kitHead)) {
      const colors = [r.full, r].map((x) => (x ? rowColors(x) : [])).sort((a, b) => b.length - a.length)[0];
      if (colors.length) {
        if (!team.kit.shirt) [team.kit.shirt, team.kit.shorts, team.kit.socks] = colors;
        state = "starters";
        continue;
      }
    }
    // A staff role ("سرمربی", "مدیر تیم") starts the staff table even when «کادر فنی» wasn't read.
    if (state === "subs" && !playerOf(r)?.number && (staffOf(r) || (r.full && staffOf(r.full)))) state = "staff";
    if (state === "kit") {
      const colors = rowColors(r);
      if (colors.length && !has(r, RE.kitHead)) {
        [team.kit.shirt, team.kit.shorts, team.kit.socks] = colors;
        state = "starters";
        continue;
      }
      const p = playerOf(r);
      if (p) {
        state = "starters";
        team.starters.push(p);
      }
      continue;
    }
    if (state === "starters" || state === "subs") {
      const p = playerOf(r);
      // Eleven starters: the next player is a substitute even if «ذخیره» wasn't read.
      if (p && state === "starters" && team.starters.length >= 11) state = "subs";
      if (p) (state === "starters" ? team.starters : team.subs).push(p);
      continue;
    }
    if (state === "staff") {
      // The full-width reading: a staff member's name can sit in the far column that the
      // players' (number + name) reading leaves out.
      const s = (r.full && staffOf(r.full)) || staffOf(r);
      if (s) team.staff.push(s);
    }
  }
  return team;
}

const OFFICIAL_KEYS: [RegExp, string][] = [
  [/ناظرداوری/, "ناظر داوری"],
  [/کمکداوراول/, "کمک داور اول"],
  [/کمکداوردوم/, "کمک داور دوم"],
  [/داورچهارم/, "داور چهارم"],
  [/داوروسط/, "داور وسط"],
  [/^ناظر/, "ناظر"],
];

/** "label: value" pairs from the header lines (labels end with a colon on the sheet). */
function headerPairs(rs: Row[]): { label: string; value: string }[] {
  const out: { label: string; value: string }[] = [];
  for (const r of rs) {
    let label: string[] = [];
    let value: string[] = [];
    const flush = () => {
      if (label.length) out.push({ label: label.join(" "), value: value.join(" ") });
      label = [];
      value = [];
    };
    let inValue = false;
    for (const w of r.words) {
      const t = w.text.trim();
      if (/[:：]$/.test(t)) {
        if (inValue) flush();
        label.push(t.replace(/[:：]$/, ""));
        inValue = true;
        continue;
      }
      if (inValue) value.push(t);
      else label.push(t);
    }
    flush();
  }
  return out;
}

/** Week, match number, date, venue and officials from the header lines. */
export function parseHeader(header: Row[]): Omit<RawSheet, "home" | "away"> {
  const sheet: Omit<RawSheet, "home" | "away"> = { officials: [] };
  const all = header.map(rowText).join("\n");
  const allLatin = latin(all);
  const round = allLatin.match(/هفته\s*(\d{1,2})|(\d{1,2})\s*هفته/);
  if (round) sheet.round = Number(round[1] ?? round[2]);
  const matchNo = allLatin.match(/شماره\s*باز[یي]?\s*[:：]?\s*(\d{1,3})|(\d{1,3})\s*شماره\s*باز/);
  if (matchNo) sheet.matchNo = Number(matchNo[1] ?? matchNo[2]);
  const date = allLatin.match(/(14\d\d)\s*[/\-.]\s*(\d{1,2})\s*[/\-.]\s*(\d{1,2})/);
  if (date) sheet.date = `${date[1]}/${date[2].padStart(2, "0")}/${date[3].padStart(2, "0")}`;
  const time = allLatin.match(/\b([01]?\d|2[0-3])\s*:\s*([0-5]\d)\b/);
  if (time) sheet.time = `${time[1].padStart(2, "0")}:${time[2]}`;

  const words2 = (v: string, n = 4) =>
    v
      .split(/\s+/)
      .map(tidy)
      .filter((t) => PERSIAN_WORD.test(t) && !isNoise(t))
      .slice(0, n)
      .join(" ");
  for (const { label, value } of headerPairs(header)) {
    const f = fold(label);
    const key = OFFICIAL_KEYS.find(([re]) => re.test(f.replace(/^.*?(ناظرداوری|کمکداور|داور|ناظر)/, "$1")));
    if (key) {
      const name = words2(value, 4);
      if (name && !sheet.officials.some((o) => o.role === key[1])) sheet.officials.push({ role: key[1], name });
    } else if (/ورزشگاه/.test(f)) {
      const v = words2(value, 4);
      if (v) sheet.venue = v;
    } else if (/محلبرگزاری|شهرمحل|برگزاری/.test(f)) {
      const v = words2(value, 2);
      if (v) sheet.city = v.replace(/^شهر\s*/, "");
    } else if (/هوا/.test(f)) {
      const v = words2(value, 2);
      if (v) sheet.weather = v;
    }
  }
  return sheet;
}

// ------------------------------------------------------------------ name correction

/** 1 = same, 0 = nothing alike (Levenshtein on folded letters). */
export function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0];
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j];
      prev[j] = Math.min(prev[j] + 1, prev[j - 1] + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

export type KnownPlayer = { name: string; number?: number };

/**
 * The closest known name: by name (≥ 0.72 alike), or with the same shirt number a looser
 * match (≥ 0.45), since the number is read far more reliably than the letters.
 */
export function matchName(raw: RawPlayer, known: KnownPlayer[]): { name: string; sure: boolean } {
  const f = fold(raw.name);
  let best: { name: string; score: number } | undefined;
  for (const k of known) {
    const s = similarity(f, fold(k.name)) + (raw.number && k.number === raw.number ? 0.25 : 0);
    if (!best || s > best.score) best = { name: k.name, score: s };
  }
  if (best && best.score >= 0.72) return { name: best.name, sure: true };
  // Close but not sure: the known name is likely right, but it is listed for a look.
  if (best && best.score >= 0.6) return { name: best.name, sure: false };
  return { name: raw.name, sure: false };
}

export function matchPerson(name: string, known: string[]): { name: string; sure: boolean } {
  const f = fold(name);
  let best: { name: string; score: number } | undefined;
  for (const k of known) {
    const s = similarity(f, fold(k));
    if (!best || s > best.score) best = { name: k, score: s };
  }
  return best && best.score >= 0.72 ? { name: best.name, sure: true } : { name, sure: false };
}

/**
 * One half of the table, row by row: each band between two row lines is cut out and the bands
 * are stacked with white space between them, so one Tesseract run reads every row on its own line.
 */
async function readBands(page: CleanPage, side: "right" | "left"): Promise<Row[]> {
  const x0 = side === "right" ? page.splitX + 4 : 0;
  const x1 = side === "right" ? page.width : page.splitX - 4;
  const ys = page.lines[side];
  const bands: { top: number; bottom: number }[] = [];
  // A row line the photo lost (glare, a fold, a stamp) merges rows: such tall bands are cut into
  // pieces of the usual row height.
  const gaps = ys.slice(1).map((y, i) => y - ys[i]).filter((g) => g >= 25).sort((a, b) => a - b);
  const usual = gaps[Math.floor(gaps.length / 3)] ?? 80;
  for (let i = 0; i + 1 < ys.length; i++) {
    const g = ys[i + 1] - ys[i];
    if (g < 25) continue;
    const n = g > usual * 1.6 ? Math.round(g / usual) : 1;
    for (let k = 0; k < n; k++) bands.push({ top: Math.round(ys[i] + (g * k) / n) + 3, bottom: Math.round(ys[i] + (g * (k + 1)) / n) - 3 });
  }
  // Row lines the photo lost at the bottom of the page: keep going in steps of the usual height.
  for (let y = (ys[ys.length - 1] ?? 0) + usual; y < page.height && bands.length < 80; y += usual) bands.push({ top: y - usual + 3, bottom: y - 3 });
  // …and at the top, where the header's lines don't cross this half.
  for (let y = (ys[0] ?? 0) - usual, k = 0; y >= 0 && k < 8; y -= usual, k++) bands.unshift({ top: y + 3, bottom: y + usual - 3 });
  if (!bands.length) return [];
  const w = x1 - x0;
  const src = sharp(page.raw, { raw: { width: page.width, height: page.height, channels: 1 } });
  // `part` < 1 keeps only the right-hand part of the half: the number and name columns (the
  // goal/card columns are empty before a match, and slanted line leftovers sit there).
  const crop = async (b: { top: number; bottom: number }, trim: number, part = 1) => {
    const t = Math.round((b.bottom - b.top) * trim);
    const top = b.top + t;
    const h = Math.max(10, b.bottom - b.top - 2 * t);
    const cw = Math.round(w * part);
    const png = await src.clone().extract({ left: x0 + w - cw, top, width: cw, height: h }).extend({ top: 20, bottom: 20, left: 20, right: 20, background: "#ffffff" }).png().toBuffer();
    return { png, top, h };
  };
  // Two readings of every row, and the surer one is kept:
  //  A/C: each row on its own as one text line: the whole half (edges trimmed: leftovers of
  //       slanted lines sit there) and only its number and name columns;
  //  B: all rows stacked into one page, read as a block.
  const a: Row[] = new Array(bands.length);
  let next = 0;
  const worker = async () => {
    while (next < bands.length) {
      const i = next++;
      const one = async (trim: number, psm: number, part = 1): Promise<Row> => {
        const { png, top, h } = await crop(bands[i], trim, part);
        const dx = x0 + w - Math.round(w * part);
        const words = await ocrWords(png, psm);
        return { y: top + h / 2, h, words: words.map((wd) => ({ ...wd, x: wd.x - 20 + dx, y: wd.y - 20 + top })) };
      };
      // A: the row as one text line (edges trimmed); C: only its number and name columns.
      const ra = await one(0.06, 7);
      const rc = await one(0, 7, 0.58);
      a[i] = rowScore(rc) > rowScore(ra) ? { ...rc, full: ra } : ra;
    }
  };
  const stacked = async (): Promise<Row[]> => {
    const GAP = 70;
    const parts = await Promise.all(bands.map((b) => crop(b, 0)));
    let y = GAP;
    const at = parts.map((p) => {
      const pos = y;
      y += p.h + 40 + GAP;
      return pos;
    });
    const png = await sharp({ create: { width: w + 40, height: y, channels: 3, background: "#ffffff" } })
      .composite(parts.map((p, i) => ({ input: p.png, left: 0, top: at[i] })))
      .greyscale()
      .png()
      .toBuffer();
    const words = await ocrWords(png, 6);
    const rows: Row[] = parts.map((p) => ({ y: p.top + p.h / 2, h: p.h, words: [] }));
    for (const wd of words) {
      const yc = wd.y + wd.h / 2;
      const i = at.findIndex((pos, k) => yc >= pos - GAP / 2 && yc < pos + parts[k].h + 40 + GAP / 2);
      if (i >= 0) rows[i].words.push({ ...wd, x: wd.x - 20 + x0, y: wd.y - 20 - at[i] + parts[i].top });
    }
    return rows;
  };
  const [b] = await Promise.all([stacked(), worker(), worker(), worker()]);
  const out = a.map((ra, i) => {
    const best = rowScore(b[i]) > rowScore(ra) ? b[i] : ra;
    const whole = ra.full ?? ra;
    return { ...best, full: rowScore(b[i]) > rowScore(whole) ? b[i] : whole };
  });
  for (const r of out) for (const x of [r, r.full!]) x.words.sort((p, q) => q.x + q.w - (p.x + p.w));
  return out.filter((r) => r.words.length);
}

/** How sure a row reading is: Tesseract's confidence over its Persian letters, plus a found shirt number. */
function rowScore(r: Row | undefined): number {
  if (!r) return -1;
  const ws = r.words.filter((w) => PERSIAN_WORD.test(tidy(w.text)) && !isNoise(tidy(w.text)));
  if (!ws.length) return 0;
  const letters = ws.reduce((s, w) => s + tidy(w.text).length, 0);
  const conf = ws.reduce((s, w) => s + w.conf * tidy(w.text).length, 0) / letters;
  return conf + (playerOf({ ...r, words: [...r.words].sort((x, y) => y.x + y.w - (x.x + x.w)) }) ? 10 : 0) + Math.min(letters, 12);
}

/** The photo without what lies around the paper (a dark table or carpet spoils the contrast and the line finding). */
async function cropToPaper(input: Buffer): Promise<Buffer | undefined> {
  const upright = await sharp(input, { failOn: "none" }).rotate().toBuffer({ resolveWithObject: true });
  const { width: W, height: H } = upright.info;
  const { data, info } = await sharp(upright.data).greyscale().resize({ width: 200 }).blur(2).raw().toBuffer({ resolveWithObject: true });
  const w = info.width;
  const h = info.height;
  const sorted = [...data].sort((a, b) => a - b);
  const mid = (sorted[Math.floor(sorted.length * 0.02)] + sorted[Math.floor(sorted.length * 0.95)]) / 2;
  const span = (n: number, m: number, at: (a: number, b: number) => number) => {
    const on = Array.from({ length: n }, (_, a) => {
      let c = 0;
      for (let b = 0; b < m; b++) if (at(a, b) > mid) c++;
      return c > m * 0.5;
    });
    return [on.indexOf(true), on.lastIndexOf(true) + 1];
  };
  const [x0, x1] = span(w, h, (x, y) => data[y * w + x]);
  const [y0, y1] = span(h, w, (y, x) => data[y * w + x]);
  const area = ((x1 - x0) * (y1 - y0)) / (w * h);
  if (x0 < 0 || y0 < 0 || area < 0.3 || area > 0.96) return undefined;
  const k = W / w;
  const left = Math.round((x0 + 1) * k);
  const top = Math.round((y0 + 1) * k);
  return sharp(upright.data)
    .extract({ left, top, width: Math.min(W, Math.round((x1 - 1) * k)) - left, height: Math.min(H, Math.round((y1 - 1) * k)) - top })
    .png()
    .toBuffer();
}

const namesIn = (r: RawSheet) => [r.home, r.away].reduce((n, t) => n + t.starters.length + t.subs.length, 0);

/** Read a sheet photo; when a side comes out short, once more with only the paper. The fuller reading wins. */
export async function readSheet(input: Buffer): Promise<RawSheet> {
  const first = await readPage(input);
  if (first.home.starters.length >= 11 && first.away.starters.length >= 11) return first;
  const paper = await cropToPaper(input).catch(() => undefined);
  const second = paper && (await readPage(paper));
  return second && namesIn(second) > namesIn(first) ? second : first;
}

/** Clean, OCR each half row by row and the header as text. */
async function readPage(input: Buffer): Promise<RawSheet> {
  const page = await cleanPage(input);
  const [right, left] = [await readBands(page, "right"), await readBands(page, "left")];
  const home = readSide(right);
  const away = readSide(left);
  // The header (venue, date, officials) is the rows above the teams' headings, both halves.
  const above = (rs: Row[], y?: number) => rs.filter((r) => r.y < (y ?? 0));
  const header = [...above(right, home.headingY), ...above(left, away.headingY)].map((r) => r.full ?? r);
  delete home.headingY;
  delete away.headingY;
  return { ...parseHeader(header), home, away };
}
