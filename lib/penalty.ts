import crypto from "node:crypto";
import { addShot, isZone, penaltyTable, shoot, SHOTS_A_DAY, upgradePenalty, type PenaltyData, type PenaltyShot } from "./penalty-rules.ts";
import { tehranDay } from "./reminder-plan.ts";
import { readStore, writeStore } from "./store";

// Store of the penalty game: five shots a day for each fan, points for goals, and a table that a
// new round, started in the panel, begins again. The result is made here, not in the browser.

export function getPenalty(): PenaltyData {
  const d = readStore<PenaltyData>("penalty", () => ({ round: 1, day: "", today: [], totals: {} }));
  return d.totals ? d : upgradePenalty(d as unknown as Parameters<typeof upgradePenalty>[0], tehranDay);
}

export const todayShots = (d = getPenalty()) => (d.day === tehranDay(Date.now()) ? d.today : []);
export const fanToday = (fanId: string) => todayShots().filter((s) => s.fanId === fanId);

/** How many shots the fan has today: the usual ones, plus those given in the panel. */
export function shotsFor(fanId: string, d = getPenalty()) {
  return SHOTS_A_DAY + (d.extra?.day === tehranDay(Date.now()) ? (d.extra.fans[fanId] ?? 0) : 0);
}

/** Gives one fan another set of shots for today. */
export function giveShots(fanId: string) {
  const d = getPenalty();
  const day = tehranDay(Date.now());
  const fans = d.extra?.day === day ? d.extra.fans : {};
  writeStore("penalty", { ...d, extra: { day, fans: { ...fans, [fanId]: (fans[fanId] ?? 0) + SHOTS_A_DAY } } });
}

export function takeShot(fanId: string, zone: unknown): { shot: PenaltyShot } | { error: string } {
  const d = getPenalty();
  if (d.off) return { error: "بازی پنالتی فعلاً بسته است." };
  if (fanToday(fanId).length >= shotsFor(fanId, d)) return { error: "ضربه‌های امروز شما تمام شده؛ فردا دوباره بزنید." };
  if (!isZone(zone)) return { error: "یک جای دروازه را انتخاب کنید." };
  const now = Date.now();
  const shot: PenaltyShot = { fanId, zone, ...shoot(zone, () => crypto.randomInt(1_000_000) / 1_000_000), at: new Date(now).toISOString() };
  writeStore("penalty", addShot(d, shot, tehranDay(now)));
  return { shot };
}

export function setPenaltyOff(off: boolean) {
  writeStore("penalty", { ...getPenalty(), off: off || undefined });
}

/** Empties the table (its best ten stay in the panel); today's shots stay used. */
export function newPenaltyRound() {
  const d = getPenalty();
  const past = [{ round: d.round, ended: new Date().toISOString(), top: penaltyTable(d.totals).slice(0, 10) }, ...(d.past ?? [])];
  writeStore("penalty", { ...d, round: d.round + 1, totals: {}, past });
}
