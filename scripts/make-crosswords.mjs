// Makes lib/crossword-puzzles.ts from the words below: node scripts/make-crosswords.mjs
// More words or another number of puzzles: edit and run again. The facts about Nassaji are those of
// lib/quiz-seed.ts. Give an answer as it is written in Persian; آ, ئ and spaces are evened out.
import fs from "node:fs";

const PUZZLES = 8;
const W = 10;
const H = 11;
const WORDS = 13;
const CLUB = 7; // words about Nassaji in each puzzle

const NASSAJI = [
  ["الهامی", "نام خانوادگی سرمربی نساجی در قهرمانی جام حذفی ۱۴۰۱", "ساکت …، مربی‌ای که با نساجی جام حذفی گرفت"],
  ["عبدی", "زنندهٔ تنها گل فینال جام حذفی ۱۴۰۱", "مهرداد …، گل‌زن دقیقهٔ ۵۸ فینال جام حذفی"],
  ["ببر", "نماد باشگاه نساجی", "حیوانی که سال ۱۳۹۲ به نشان نساجی اضافه شد"],
  ["قرمز", "رنگ اصلی پیراهن نساجی"],
  ["سرمه‌ای", "رنگ نخستین پیراهن نساجی، پیش از قرمز"],
  ["وطنی", "نام ورزشگاه خانگی نساجی: شهید …", "ورزشگاه قدیمی قائمشهر، افتتاح ۱۳۲۵"],
  ["قائمشهر", "شهر باشگاه نساجی"],
  ["آلومینیوم", "حریف اراکی نساجی در فینال جام حذفی ۱۴۰۱"],
  ["استقلال", "تیمی که نساجی در یک‌چهارم نهایی جام حذفی ۱۴۰۱ در پنالتی حذفش کرد", "حریف نساجی در سوپرجام ۱۴۰۱"],
  ["کرمان", "شهر حریف نساجی در نیمه‌نهایی جام حذفی ۱۴۰۱"],
  ["ممبئی", "شهر نخستین حریف آسیایی نساجی"],
  ["هند", "کشور نخستین حریف نساجی در لیگ قهرمانان آسیا"],
  ["حسینی", "احسان …، از گل‌زنان نخستین بازی آسیایی نساجی"],
  ["آزادی", "ورزشگاه میزبان فینال جام حذفی ۱۴۰۱", "محمدرضا …، از گل‌زنان نساجی در نخستین بازی آسیایی"],
  ["آزادگان", "لیگی که نساجی در فصل ۱۴۰۴–۱۴۰۵ قهرمانش شد"],
  ["عنایتی", "سرمربی نساجی در ۱۳ بازی پایانی فصل ۱۴۰۴–۱۴۰۵"],
  ["علیزاده", "هادی …، نخستین سرمربی نساجی"],
  ["حجازی", "دروازه‌بان افسانه‌ای ایران که سال ۱۳۸۵ سرمربی نساجی شد"],
  ["نکونام", "مربی‌ای که سال ۱۳۹۷ نساجی را به لیگ برتر رساند"],
  ["میلوشویچ", "اسطورهٔ صرب که سال ۱۴۰۴ سرمربی نساجی شد"],
  ["آلکاراز", "مربی اسپانیایی نساجی در فصل ۱۴۰۲–۱۴۰۳"],
  ["دست‌نشان", "نادر …، اسطوره و کاپیتان سابق نساجی"],
  ["نادر", "نام کوچک دست‌نشان، اسطورهٔ نساجی"],
  ["حدادیان", "مالک باشگاه نساجی در سال‌های اخیر"],
  ["پرهام", "خریدار باشگاه نساجی در سال ۱۳۸۷"],
  ["تبریز", "شهری که اول قرار بود میزبان فینال جام حذفی ۱۴۰۱ باشد"],
  ["راه‌آهن", "تیمی که نساجی با شکست دادنش در ۱۳۹۷ به لیگ برتر رسید"],
  ["پاکستان", "کشور میزبان جامی که منتخب مازندران با بازیکنان نساجی در ۱۳۶۴ برد"],
  ["نهم", "بهترین رتبهٔ نساجی در لیگ برتر (فصل ۹۸–۹۹)"],
  ["اردیبهشت", "ماه تأسیس نساجی", "ماه قهرمانی نساجی در جام حذفی ۱۴۰۱"],
  ["کارگر", "شغل بیشتر بازیکنان نخستین نساجی"],
  ["کارخانه", "جایی که باشگاه نساجی نامش را از آن گرفت"],
  ["مازندران", "استان باشگاه نساجی"],
  ["ساری", "نام خیابانی در قائمشهر که نساجی در آن تأسیس شد"],
  ["عباس‌زاده", "محمد …، زنندهٔ ۱۵ گل در ۱۵ بازی برای نساجی در فصل ۹۶–۹۷"],
  ["هفده", "تعداد قهرمانی‌های نساجی در لیگ استان مازندران (به حروف)"],
  ["حذفی", "جامی که نساجی سال ۱۴۰۱ قهرمانش شد: جام …"],
];
const FOOTBALL = [
  ["مسی", "کاپیتان آرژانتین در قهرمانی جام جهانی ۲۰۲۲"],
  ["قطر", "میزبان جام جهانی ۲۰۲۲"],
  ["برزیل", "نخستین کشوری که پنج بار قهرمان جام جهانی شد"],
  ["آرژانتین", "قهرمان جام جهانی ۲۰۲۲"],
  ["پله", "ستارهٔ برزیلی با سه قهرمانی جام جهانی"],
  ["مارادونا", "صاحب گل «دست خدا»"],
  ["زیدان", "زنندهٔ دو گل فرانسه در فینال جام جهانی ۱۹۹۸"],
  ["دایی", "زنندهٔ ۱۰۹ گل ملی برای ایران"],
  ["عزیزی", "زنندهٔ گل صعود ایران به جام جهانی ۱۹۹۸ در ملبورن"],
  ["استرالیا", "حریف ایران در حماسهٔ ملبورن"],
  ["استیلی", "زنندهٔ گل اول ایران به آمریکا در جام جهانی ۱۹۹۸"],
  ["مهدوی‌کیا", "زنندهٔ گل دوم ایران به آمریکا در جام جهانی ۱۹۹۸"],
  ["اروگوئه", "نخستین قهرمان جام جهانی (۱۹۳۰)"],
  ["کرنر", "ضربه از گوشهٔ زمین"],
  ["پنالتی", "ضربه از نقطهٔ ۱۱ متری"],
  ["آفساید", "خطای جلوتر بودن مهاجم از مدافعان"],
  ["هت‌تریک", "سه گل یک بازیکن در یک بازی"],
  ["میلان", "باشگاه ایتالیایی با هفت قهرمانی در اروپا"],
  ["بایرن", "باشگاه پرافتخار مونیخ"],
  ["آژاکس", "باشگاه آمستردام"],
  ["کرایف", "ستارهٔ هلندی و پیراهن شمارهٔ ۱۴"],
  ["یاشین", "تنها دروازه‌بانی که توپ طلا گرفته"],
  ["بوفون", "دروازه‌بان ایتالیا در قهرمانی جام جهانی ۲۰۰۶"],
  ["سپاهان", "تیم زردپوش اصفهان"],
  ["تراکتور", "تیم سرخ‌پوش تبریز"],
  ["فولاد", "نمایندهٔ خوزستان با پیراهن قرمز در لیگ برتر"],
  ["ملوان", "تیم بندر انزلی"],
  ["طارمی", "آقای گل لیگ پرتغال در فصل ۲۰۲۲–۲۰۲۳"],
  ["سردار", "نام کوچک آزمون، مهاجم تیم ملی"],
  ["فغانی", "داور ایرانی فینال المپیک ۲۰۱۶"],
  ["کی‌روش", "سرمربی پرتغالی ایران در جام جهانی ۲۰۱۴ و ۲۰۱۸"],
  ["پاس", "باشگاه تهرانی، قهرمان باشگاه‌های آسیا در ۱۹۹۳"],
  ["دربی", "بازی دو رقیب هم‌شهری"],
  ["کاپیتان", "بازیکنی که بازوبند می‌بندد"],
  ["بازوبند", "نشان کاپیتان"],
  ["سوت", "وسیلهٔ داور برای اعلام خطا"],
  ["تور", "پشت دروازه آویزان است"],
  ["دروازه", "جایی که توپ باید از خطش بگذرد"],
  ["یازده", "تعداد بازیکنان یک تیم در زمین (به حروف)"],
  ["ویمبلی", "ورزشگاه معروف لندن"],
  ["ماراکانا", "ورزشگاه معروف ریو دو ژانیرو"],
  ["ایتالیا", "قهرمان جام جهانی ۲۰۰۶"],
  ["فرانسه", "قهرمان جام جهانی ۲۰۱۸"],
  ["اسپانیا", "قهرمان جام جهانی ۲۰۱۰"],
  ["کرواسی", "نایب‌قهرمان جام جهانی ۲۰۱۸"],
  ["مودریچ", "بهترین بازیکن جام جهانی ۲۰۱۸"],
  ["ژاپن", "میزبان مشترک جام جهانی ۲۰۰۲ با کرهٔ جنوبی"],
  ["توتی", "اسطورهٔ باشگاه رم با پیراهن شمارهٔ ۱۰"],
  ["مالدینی", "پائولو …، مدافع و کاپیتان اسطوره‌ای میلان"],
  ["سکو", "جای تماشاگران ورزشگاه"],
  ["چمن", "کف زمین فوتبال"],
  ["زرد", "رنگ کارت اخطار"],
  ["ذخیره", "بازیکن نیمکت‌نشین"],
  ["تکل", "گرفتن توپ با سر خوردن روی زمین"],
  ["دریبل", "رد شدن از بازیکن حریف با توپ"],
  ["مصدوم", "بازیکن آسیب‌دیده"],
  ["داور", "قاضی زمین"],
];

const plain = (s) => s.replace(/[\s\u200c]/g, "").replace(/آ/g, "ا").replace(/ئ/g, "ی");
let seed = 20261226;
const rnd = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const used = new Map(); // how often each word was used so far
const fits = (grid, taken, a, x, y, down) => {
  const at = (cx, cy) => grid.get(`${cx},${cy}`);
  const [dx, dy] = down ? [0, 1] : [1, 0];
  if (x < 0 || y < 0 || x + dx * (a.length - 1) >= W || y + dy * (a.length - 1) >= H) return -1;
  if (at(x - dx, y - dy) || at(x + dx * a.length, y + dy * a.length)) return -1;
  let cross = 0;
  for (let i = 0; i < a.length; i++) {
    const cx = x + dx * i, cy = y + dy * i, c = at(cx, cy);
    if (c) {
      if (c !== a[i] || taken.has(`${cx},${cy},${down}`)) return -1;
      cross++;
    } else if (at(cx + dy, cy + dx) || at(cx - dy, cy - dx)) return -1; // would touch another word
  }
  return cross;
};
function attempt() {
  // Words used less often come first, with some chance for the others.
  const pick = (list) => list.map((w) => [(used.get(w[0]) ?? 0) + rnd() * 1.6, w]).sort((p, q) => p[0] - q[0]).map((p) => p[1]);
  const club = pick(NASSAJI).slice(0, 24), other = pick(FOOTBALL).slice(0, 26);
  const grid = new Map(), taken = new Set(), words = []; // taken: letters by the direction of their word
  let score = 0, clubs = 0;
  const put = (w, x, y, down, isClub) => {
    const a = plain(w[0]);
    [...a].forEach((c, i) => {
      const cell = `${x + (down ? 0 : i)},${y + (down ? i : 0)}`;
      grid.set(cell, c);
      taken.add(`${cell},${down}`);
    });
    words.push({ x, y, down, a, w });
    if (isClub) clubs++;
  };
  const queue = club;
  const first = queue.splice(queue.findIndex((w) => plain(w[0]).length > 5), 1)[0];
  put(first, Math.floor((W - plain(first[0]).length) / 2), 5, false, true);
  // Words that did not fit get another try once more words are down.
  const place = (list, isClub, full) => {
    for (let pass = 0; pass < 3; pass++) for (const w of list) {
      if (full()) return;
      if (words.some((x) => x.w === w)) continue;
      const a = plain(w[0]);
      let best;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (const down of [true, false]) {
        const c = fits(grid, taken, a, x, y, down);
        const v = c + rnd() * 0.5;
        if (c > 0 && (!best || v > best.v)) best = { x, y, down, c, v };
      }
      if (best) { put(w, best.x, best.y, best.down, isClub); score += best.c; }
    }
  };
  place(queue, true, () => clubs >= CLUB);
  if (clubs < CLUB) return;
  place(other, false, () => words.length >= WORDS);
  if (words.length < WORDS) return;
  const xs = [...grid.keys()].map((k) => k.split(",").map(Number));
  const minX = Math.min(...xs.map((p) => p[0])), minY = Math.min(...xs.map((p) => p[1]));
  // Prefers many crossings and few words of earlier puzzles.
  const old = words.reduce((n, w) => n + (used.get(w.w[0]) ?? 0), 0);
  return { score, old, words: words.map((w) => ({ ...w, x: w.x - minX, y: w.y - minY })), w: Math.max(...xs.map((p) => p[0])) - minX + 1, h: Math.max(...xs.map((p) => p[1])) - minY + 1 };
}

const puzzles = [];
for (let n = 0; n < PUZZLES; n++) {
  let best;
  let ok = 0;
  for (let t = 0; t < 1500; t++) {
    const p = attempt();
    if (p) ok++;
    if (p && (!best || p.score - p.old > best.score - best.old)) best = p;
  }
  if (!best) throw new Error("no layout");
  const starts = [...new Set(best.words.map((w) => w.y * 100 + w.x))].sort((a, b) => a - b);
  const words = best.words.map((w) => {
    const times = used.get(w.w[0]) ?? 0;
    used.set(w.w[0], times + 1);
    const clues = w.w.slice(1);
    return { n: starts.indexOf(w.y * 100 + w.x) + 1, down: w.down, x: w.x, y: w.y, answer: w.a, clue: clues[times % clues.length] };
  });
  words.sort((a, b) => Number(a.down) - Number(b.down) || a.n - b.n);
  puzzles.push({ w: best.w, h: best.h, words });
  console.log(`#${n + 1} ${best.w}×${best.h}, crossings ${best.score}, ${ok} layouts to choose from`);
}
console.log("used:", used.size, "most:", Math.max(...used.values()));
const out = process.argv[2] ?? new URL("../lib/crossword-puzzles.ts", import.meta.url);
fs.writeFileSync(out, `// Written by scripts/make-crosswords.mjs. x counts from the right, as Persian is written.\nimport type { Puzzle } from "./crossword-rules.ts";\n\nexport const PUZZLES: Puzzle[] = [\n${puzzles.map((p) => `  {\n    w: ${p.w}, h: ${p.h}, words: [\n${p.words.map((w) => `      ${JSON.stringify(w)},`).join("\n")}\n    ],\n  },`).join("\n")}\n];\n`);
