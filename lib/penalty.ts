import crypto from "node:crypto";
import { isZone, shoot, type PenaltyShot } from "./penalty-rules.ts";
import { readStore, writeStore } from "./store";

// Shots of the penalty game. Each fan has one shot in a round; a new round, started in the panel,
// gives everyone one more. The result is made here, not in the browser.

type Data = { off?: boolean; round: number; shots: PenaltyShot[] };
const data = () => readStore<Data>("penalty", () => ({ round: 1, shots: [] }));

export const penaltyOn = () => !data().off;

/** This round's number and shots, newest first. */
export function penaltyRound() {
  const d = data();
  return { round: d.round, off: !!d.off, shots: d.shots.filter((s) => s.round === d.round).reverse() };
}

export const fanShot = (fanId: string) => penaltyRound().shots.find((s) => s.fanId === fanId);

/** Takes the fan's only shot; a second one gives back the first with `again`. */
export function takeShot(fanId: string, zone: unknown): { shot: PenaltyShot; again?: true } | { error: string } {
  const d = data();
  const first = fanShot(fanId);
  if (first) return { shot: first, again: true };
  if (d.off) return { error: "بازی پنالتی فعلاً بسته است." };
  if (!isZone(zone)) return { error: "یک جای دروازه را انتخاب کنید." };
  const shot: PenaltyShot = { fanId, round: d.round, zone, ...shoot(zone, () => crypto.randomInt(1_000_000) / 1_000_000), at: new Date().toISOString() };
  writeStore("penalty", { ...d, shots: [...d.shots, shot] });
  return { shot };
}

export function setPenaltyOff(off: boolean) {
  writeStore("penalty", { ...data(), off: off || undefined });
}

export function newPenaltyRound() {
  const d = data();
  writeStore("penalty", { ...d, round: d.round + 1 });
}
