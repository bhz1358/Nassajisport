// Turns what lib/sheet-ocr.ts read off a match-sheet photo into a match-report draft: finds the
// league fixture (week, or date), puts known names in place of OCR slips (the squad and earlier
// reports), and lists what still needs a look. The draft pre-fills the report editor. One read from
// the channel's #ترکیب post is published at once (publishDraft); the admin can correct it there.

import { jalaliPartsToIso } from "./jalali";
import { getLeague } from "./league";
import { getReports, reportId, saveReports, siteTeam, type MatchReport, type SheetPlayer, type TeamSheet } from "./match-reports";
import { fixtureKey } from "./predict-score";
import { readLineupText } from "./lineup-text.ts";
import { fold, matchName, matchPerson, similarity, type KnownPlayer, type RawSheet, type RawTeam } from "./sheet-ocr";
import { HOME_TEAM } from "./site";
import { getSquad } from "./squad";
import { readStore, writeStore } from "./store";
import type { Fixture } from "./types";

export type SheetDraft = {
  fixture?: string;
  report: Omit<MatchReport, "id" | "createdAt">;
  /** Names read but not found among known names, and parts not read at all. */
  check: string[];
  /** Sides whose names are known players or were typed: only these are published unchecked. */
  sure?: { home: boolean; away: boolean };
  createdAt: string;
};

const WEATHER = ["مساعد", "نامساعد", "بارانی", "ابری", "آفتابی", "برفی", "سرد", "گرم", "مه‌آلود"];
const STORE = "match-report-draft";
export const getDraft = () => readStore<SheetDraft | null>(STORE, () => null);
export const saveDraft = (d: SheetDraft | null) => writeStore(STORE, d);

/** The report the draft belongs to: the saved report of that match, else "new". */
export function draftTarget(d: SheetDraft): string {
  const f = d.fixture ? getLeague().fixtures.find((x) => fixtureKey(x) === d.fixture) : undefined;
  return (f && getReports().find((r) => r.round === f.round && r.date.slice(0, 10) === f.date.slice(0, 10))?.id) || "new";
}

/**
 * The team whose earlier line-ups best match these names (for when the sheet's team name and
 * week weren't read): the most names at least 0.72 alike.
 */
function guessTeam(raw: RawTeam, except?: string): string | undefined {
  const byTeam = new Map<string, KnownPlayer[]>();
  for (const s of getReports().flatMap((r) => [r.home, r.away])) {
    const t = siteTeam(s.team);
    if (t === except) continue;
    byTeam.set(t, [...(byTeam.get(t) ?? []), ...[...s.starters, ...s.subs].map((p) => ({ name: p.name, number: p.number }))]);
  }
  if (except !== HOME_TEAM) byTeam.set(HOME_TEAM, [...(byTeam.get(HOME_TEAM) ?? []), ...getSquad().players.map((p) => ({ name: p.name, number: p.number }))]);
  let best: { team: string; hits: number } | undefined;
  for (const [team, known] of byTeam) {
    const hits = [...raw.starters, ...raw.subs].filter((p) => matchName(p, known).sure).length;
    if (hits >= 4 && (!best || hits > best.hits)) best = { team, hits };
  }
  return best?.team;
}

/** The team name read off the sheet's heading, when it is (close to) a team of the league. */
function headingTeam(raw: RawTeam): string | undefined {
  const name = raw.team?.replace(/^تیم\s+/, "").trim();
  if (!name) return undefined;
  const league = getLeague();
  const teams = [...new Set([HOME_TEAM, ...league.standings.map((r) => r.team), ...league.fixtures.flatMap((f) => [f.home, f.away])])];
  const t = siteTeam(name);
  if (teams.includes(t)) return t;
  const best = teams.map((k) => ({ k, s: similarity(fold(k), fold(name)) })).sort((a, b) => b.s - a.s)[0];
  return best && best.s >= 0.75 ? best.k : undefined;
}

/** The two teams: the names read off the sheet when they are league teams, else guessed from the players. */
function sheetTeams(raw: RawSheet) {
  const home = headingTeam(raw.home) ?? guessTeam(raw.home);
  const away = headingTeam(raw.away) ?? guessTeam(raw.away, home);
  return { home, away };
}

function findFixture(raw: RawSheet): Fixture | undefined {
  const club = getLeague().fixtures.filter((f) => f.home === HOME_TEAM || f.away === HOME_TEAM);
  const { home, away } = sheetTeams(raw);
  // Teams read off the sheet that a fixture contradicts rule it out.
  const fits = (f: Fixture) => (!home || f.home === home) && (!away || f.away === away);
  if (raw.round) {
    const f = club.find((x) => x.round === raw.round && fits(x));
    if (f) return f;
  }
  const iso = raw.date ? jalaliPartsToIso(raw.date, raw.time) : undefined;
  if (iso) {
    // Matches can be days apart: the nearest one to the sheet's date that fits its teams.
    const t = Date.parse(iso);
    const f = club
      .filter((x) => Math.abs(Date.parse(x.date) - t) < 3 * 86_400_000 && fits(x))
      .sort((a, b) => Math.abs(Date.parse(a.date) - t) - Math.abs(Date.parse(b.date) - t))[0];
    if (f) return f;
  }
  // Neither read: the teams (from the heading, or the players' names), and of their matches the one nearest to now.
  if (!home || !away) return undefined;
  return getLeague()
    .fixtures.filter((f) => f.home === home && f.away === away)
    .sort((a, b) => Math.abs(Date.parse(a.date) - Date.now()) - Math.abs(Date.parse(b.date) - Date.now()))[0];
}

/** Players, staff and kits the site already has for a team (club squad + earlier reports). */
function knownFor(team: string) {
  const reports = getReports();
  const sheets = reports.flatMap((r) => [r.home, r.away]).filter((s) => siteTeam(s.team) === team);
  const players: KnownPlayer[] = sheets.flatMap((s) => [...s.starters, ...s.subs]).map((p) => ({ name: p.name, number: p.number }));
  const staff = sheets.flatMap((s) => s.staff.map((x) => x.name));
  if (team === HOME_TEAM) {
    const squad = getSquad();
    // The squad first: its numbers are the season's.
    players.unshift(...squad.players.map((p) => ({ name: p.name, number: p.number })));
    staff.unshift(...squad.staff.map((s) => s.name));
  }
  const lastKit = (side: "home" | "away") =>
    [...reports].sort((a, b) => b.date.localeCompare(a.date)).find((r) => siteTeam(r[side].team) === team)?.[side].kit;
  return { players, staff, lastKit };
}

function teamSheet(raw: RawTeam, team: string, side: "home" | "away", check: string[]): TeamSheet {
  const known = knownFor(team);
  const fix = (list: RawTeam["starters"]): SheetPlayer[] => {
    const seen = new Set<string>();
    const out: SheetPlayer[] = [];
    for (const p of list) {
      const m = matchName(p, known.players);
      // A sure match takes the known shirt number when the read one disagrees (numbers are often misread).
      const k = m.sure ? known.players.find((x) => x.name === m.name && x.number) : undefined;
      const number = k?.number ?? p.number;
      if (seen.has(m.name)) continue;
      seen.add(m.name);
      if (!m.sure) check.push(`${team}: «${p.number ?? ""} ${p.name}»${m.name !== p.name ? ` ← ${m.name}؟` : ""}`);
      out.push({ ...(number ? { number } : {}), name: m.name });
    }
    return out;
  };
  const starters = fix(raw.starters);
  const subs = fix(raw.subs).filter((p) => !starters.some((s) => s.name === p.name));
  if (starters.length !== 11) check.push(`${team}: ${starters.length.toLocaleString("fa-IR")} بازیکن در ترکیب اصلی خوانده شد (باید ۱۱ باشد)`);
  const staff = raw.staff.map((s) => {
    const m = matchPerson(s.name, known.staff);
    if (!m.sure) check.push(`${team}: «${s.role}: ${m.name}»`);
    return { role: s.role, name: m.name };
  });
  if (!staff.length) {
    // Not read: the team's staff from its latest report, to check against the photo.
    const prev = [...getReports()].sort((a, b) => b.date.localeCompare(a.date)).flatMap((r) => [r.home, r.away]).find((t) => siteTeam(t.team) === team && t.staff.length);
    if (prev) staff.push(...prev.staff);
    check.push(prev ? `${team}: کادر فنی خوانده نشد؛ کادر گزارش قبلی گذاشته شد` : `${team}: کادر فنی خوانده نشد`);
  }
  const prev = known.lastKit(side);
  const kit = { shirt: raw.kit.shirt ?? prev?.shirt, shorts: raw.kit.shorts ?? prev?.shorts, socks: raw.kit.socks ?? prev?.socks };
  return { team, kit, starters, subs, staff };
}

/** A sheet nothing was read from. */
export const emptySheet = (): RawSheet => ({ officials: [], home: { kit: {}, starters: [], subs: [], staff: [] }, away: { kit: {}, starters: [], subs: [], staff: [] } });

/** Adds what the post's own text says: typed line-ups win over the photo's, the rest fills gaps. */
function withText(raw: RawSheet, text: string, f: Fixture): RawSheet {
  const t = readLineupText(text, f.home, f.away, HOME_TEAM);
  const side = (s: "home" | "away"): RawTeam => ({
    ...raw[s],
    starters: t[s].starters.length >= 9 || t[s].starters.length > raw[s].starters.length ? t[s].starters : raw[s].starters,
    subs: t[s].subs.length > raw[s].subs.length ? t[s].subs : raw[s].subs,
    staff: raw[s].staff.length ? raw[s].staff : t[s].staff,
  });
  return { ...raw, home: side("home"), away: side("away"), officials: raw.officials.length ? raw.officials : t.officials, venue: raw.venue ?? t.venue, weather: raw.weather ?? t.weather };
}

/**
 * Publishes a draft as its match's report. Not over a report an admin saved: then the draft waits
 * in the panel. A side with too few names read, or unknown
 * ones among them (likely misread), stays empty: the photo shows it and the draft waits for a check.
 */
export function publishDraft(d: SheetDraft): { id: string } | { waits: string } {
  const f = getLeague().fixtures.find((x) => d.fixture && fixtureKey(x) === d.fixture);
  if (!f) return { waits: "بازی در برنامهٔ بازی‌ها پیدا نشد" };
  const reports = getReports();
  const target = draftTarget(d);
  const old = reports.find((r) => r.id === target);
  if (old && !old.auto) return { waits: "گزارش این بازی را قبلاً ادمین ذخیره کرده است و دست نخورد" };
  const side = (t: TeamSheet, sure = true): TeamSheet =>
    t.starters.length < 7 || !sure
      ? { ...t, starters: [], subs: [], staff: [] }
      : // Staff taken over from an earlier report wasn't on this sheet.
        { ...t, staff: d.check.some((c) => c.startsWith(`${t.team}: کادر فنی خوانده نشد`)) ? [] : t.staff };
  const report: MatchReport = {
    ...d.report,
    id: old?.id ?? reportId(f.round, f.home, f.away, f.date),
    round: f.round,
    date: f.date,
    home: side(d.report.home, d.sure?.home),
    away: side(d.report.away, d.sure?.away),
    auto: true,
    createdAt: old?.createdAt ?? new Date().toISOString(),
  };
  // An edited post must not take back names an earlier try did read.
  const names = (r: MatchReport) => r.home.starters.length + r.away.starters.length;
  if (old && names(old) > names(report)) return { id: old.id };
  saveReports(old ? reports.map((r) => (r.id === old.id ? report : r)) : [report, ...reports]);
  return { id: report.id };
}

/** `post`: the channel post the photo came with: its text, and the match on at that time. */
export function draftFromSheet(sheet: RawSheet, sheetImage?: string, post?: { text: string; match?: Fixture }): SheetDraft {
  const check: string[] = [];
  const f = findFixture(sheet) ?? post?.match;
  const raw = f && post ? withText(sheet, post.text, f) : sheet;
  if (!f) check.push("بازی در برنامهٔ بازی‌ها پیدا نشد؛ آن را از فهرست انتخاب کنید");
  const guessed = f ? undefined : sheetTeams(raw);
  const home = f?.home ?? guessed?.home ?? (raw.home.team ? siteTeam(raw.home.team) : HOME_TEAM);
  const away = f?.away ?? guessed?.away ?? (raw.away.team ? siteTeam(raw.away.team) : "");
  const officialsKnown = getReports().flatMap((r) => r.officials.map((o) => o.name));
  const officials = raw.officials.map((o) => {
    const m = matchPerson(o.name, officialsKnown);
    if (!m.sure) check.push(`داوران: «${o.role}: ${m.name}»`);
    return { role: o.role, name: m.name };
  });
  if (officials.length < 4) check.push("همهٔ داوران خوانده نشدند");
  const last = [...getReports()].sort((a, b) => b.date.localeCompare(a.date)).find((r) => siteTeam(r.home.team) === home);
  const homeSheet = teamSheet(raw.home, home, "home", check);
  const awaySheet = teamSheet(raw.away, away, "away", check);
  const isSure = (t: TeamSheet, typed: boolean) => {
    const names = new Set(knownFor(t.team).players.map((p) => p.name));
    return typed || t.starters.filter((p) => names.has(p.name)).length >= 9;
  };
  const sure = { home: isSure(homeSheet, raw.home.starters !== sheet.home.starters), away: isSure(awaySheet, raw.away.starters !== sheet.away.starters) };
  for (const [t, ok] of [[homeSheet, sure.home], [awaySheet, sure.away]] as const) if (t.starters.length && !ok) check.push(`ترکیب ${t.team} منتشر نشد: خواندن نام‌ها مطمئن نیست؛ بررسی و ذخیره کنید`);
  return {
    sure,
    fixture: f ? fixtureKey(f) : undefined,
    report: {
      round: f?.round ?? raw.round,
      matchNo: raw.matchNo,
      competition: last?.competition,
      date: f?.date ?? (raw.date ? jalaliPartsToIso(raw.date, raw.time) : undefined) ?? new Date().toISOString(),
      // A home ground doesn't move: an earlier report of the same home team beats the OCR.
      city: last?.city ?? raw.city,
      venue: last?.venue ?? f?.venue ?? raw.venue,
      weather: WEATHER.find((w) => raw.weather?.includes(w)) ?? raw.weather?.split(" ")[0],
      home: homeSheet,
      away: awaySheet,
      officials,
      sheetImage,
    },
    check,
    createdAt: new Date().toISOString(),
  };
}
