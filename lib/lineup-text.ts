// Reads what the text of a #ترکیب post says about the match: the line-ups (one player per line or a
// list with commas), substitutes, coaches, referees, ground. Used beside the photo's own reading
// (lib/sheet-ocr.ts): typed names are surer than names read off a photo. Pure functions.

import { fold, latin, type RawPlayer, type RawSheet, type RawTeam } from "./sheet-ocr.ts";

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}\u{25A0}-\u{25FF}]/gu;
/** "ترکیب اصلی", "یازده نفره", or a line of the team ("مدافعان: …"). */
const STARTERS = /ترکیب|یازده|۱۱ نفره|11 نفره|بازیکنان اصلی|^(?:دروازه[‌ ]?بان|مدافع|هافبک|مهاجم|وینگر|خط (?:دفاع|میانی|حمله))/;
const SUBS = /ذخیره|نیمکت|تعویضی|جانشین/;
const STAFF = /^(?:سرمربی|کمک[‌ ]?مربی|مربی|مدیر|سرپرست|آنالیزور|پزشک|بدنساز|تدارکات)/;
const OFFICIAL = /^(?:داور|کمک[‌ ]?داور|ناظر|VAR)/;
const NAME = /^[ء-يپچژکگیآ‌]+(?:\s+[ء-يپچژکگیآ‌]+){0,3}$/;
/** Words of sentences, not of names. */
const NOT_NAME = /(?:^|\s)(?:تیم|بازی|دیدار|مقابل|هفته|لیگ|ساعت|امروز|امشب|رسمی|اعلام|شد|است|را|به|از|برای|با|در|زنده|پخش|ورزشگاه|نتیجه|هوادار\S*|کانال)(?:\s|$)/;

const blank = (): RawTeam => ({ kit: {}, starters: [], subs: [], staff: [] });

/** `home` and `away`: the teams of the fixture; lines before any team's name are about `ours`. */
export function readLineupText(text: string, home: string, away: string, ours: string): RawSheet {
  const out: RawSheet = { officials: [], home: blank(), away: blank() };
  // A team is named in full or by its first word ("نساجی", "پرسپولیس").
  const teams = ([["home", home], ["away", away]] as const).map(([side, name]) => ({ side, full: fold(name), first: fold(name.split(/\s+/)[0]) }));
  const sideIn = (line: string) => {
    const f = fold(line);
    const words = line.split(/[\s:：،,()\-–]+/).map(fold);
    // The first word alone only as a whole word of some length ("گل" of «گل گهر» is in many lines).
    const at = teams
      .map((t) => ({ side: t.side, i: f.includes(t.full) ? f.indexOf(t.full) : t.first.length > 3 && words.includes(t.first) ? f.indexOf(t.first) : Infinity }))
      .filter((t) => t.i < Infinity);
    return at.sort((a, b) => a.i - b.i)[0]?.side;
  };
  let side: "home" | "away" = away === ours ? "away" : "home";
  let list: "starters" | "subs" | undefined;
  const add = (part: string) => {
    if (!list) return;
    // "9 - جواد…": the dash after a shirt number separates nothing.
    for (const piece of latin(part).replace(/(^|[،,])\s*(\d{1,2})\s*[-–—.:)]+\s*/g, "$1$2 ").split(/[،,؛;/|•+]|\s[-–—]\s|\s+و\s+/)) {
      const m = (piece.replace(/[([][^)\]]*[)\]]/g, " ")).trim().match(/^(\d{1,2})?[\s\-–—_.:)]*(.*?)[\s\-–—_.:]*(\d{1,2})?$/);
      const name = m?.[2].replace(/\s+/g, " ").trim() ?? "";
      if (name.length < 3 || name.length > 32 || !NAME.test(name) || NOT_NAME.test(name)) continue;
      const number = Number(m![1] ?? m![3]) || undefined;
      const p: RawPlayer = { ...(number ? { number } : {}), name };
      const t = out[side];
      if ([...t.starters, ...t.subs].some((x) => fold(x.name) === fold(name))) continue;
      if (list === "starters" && t.starters.length >= 11) continue;
      t[list].push(p);
    }
  };
  for (const rawLine of text.replace(/\r/g, "").split("\n")) {
    const tagsOnly = /^\s*(#\S+\s*)+$/.test(rawLine);
    const line = rawLine.replace(EMOJI, " ").replace(/@\w+|https?:\/\/\S+|t\.me\/\S+/g, " ").replace(/#([\p{L}\p{N}_]+)/gu, (_, t: string) => t.replace(/_/g, " ")).replace(/\s+/g, " ").replace(/^[\s\-–—*•]+/, "").trim();
    if (!line) continue;
    const colon = line.match(/^([^:：]{2,40})[:：]\s*(.*)$/);
    const head = colon ? colon[1].trim() : line;
    const rest = colon ? colon[2].trim() : "";
    const round = latin(line).match(/هفته\S*\s+(\d{1,2})/);
    if (round) out.round ??= Number(round[1]);
    // "سرمربی: …", "داور وسط: …"
    if (colon && OFFICIAL.test(head)) {
      for (const n of rest.split(/[،,]|\s+و\s+/).map((x) => x.trim())) if (NAME.test(n)) out.officials.push({ role: head, name: n });
      continue;
    }
    if (colon && STAFF.test(head)) {
      if (NAME.test(rest)) out[side].staff.push({ role: head, name: rest });
      continue;
    }
    if (/^(?:ورزشگاه|محل|استادیوم)/.test(line)) {
      const v = (colon && !/^ورزشگاه\s+\S/.test(head) ? rest : line).split(/[،,|]|\s[-–]\s/)[0].trim();
      if (v) out.venue ??= /ورزشگاه/.test(v) ? v : `ورزشگاه ${v}`;
      continue;
    }
    if (colon && /هوا/.test(head)) {
      if (rest) out.weather ??= rest;
      continue;
    }
    // A heading: a team's name, or which list follows. A player's line starts with a number or is only a name.
    const team = /^\d/.test(latin(line)) && !colon ? undefined : sideIn(head);
    const isSubs = SUBS.test(head);
    const isStart = !isSubs && STARTERS.test(head);
    if (team || isSubs || isStart) {
      if (team) side = team;
      if (isSubs) list = "subs";
      else if (isStart || (team && !tagsOnly)) list = "starters";
      if (colon) add(rest);
      continue;
    }
    if (tagsOnly) continue;
    add(line);
  }
  return out;
}
