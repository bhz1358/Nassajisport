// The penalty game (a few shots a day for each fan): rules only. The goal has six places, seen from behind the ball:
//   0 1 2   high: left, middle, right
//   3 4 5   low
// The keeper goes to a side by chance before the shot is known. A low shot on his side is always
// saved; a high one often gets past him, but may also go over the bar.

export type PenaltyResult = "goal" | "save" | "over";
export type PenaltyShot = { fanId: string; zone: number; keeper: number; result: PenaltyResult; at: string };

export const isZone = (z: unknown): z is number => Number.isInteger(z) && (z as number) >= 0 && (z as number) < 6;

/** `rnd` gives numbers in [0, 1). */
export function shoot(zone: number, rnd: () => number): { keeper: number; result: PenaltyResult } {
  const keeper = Math.floor(rnd() * 3);
  const luck = rnd();
  const high = zone < 3;
  if (high && luck < 0.15) return { keeper, result: "over" };
  if (keeper !== zone % 3) return { keeper, result: "goal" };
  return { keeper, result: high && luck >= 0.65 ? "goal" : "save" };
}

/** Shots a fan has each day (Tehran), and the points of a goal. */
export const SHOTS_A_DAY = 5;
export const GOAL_POINTS = 10;

export type PenaltyTotal = { shots: number; goals: number; /** Time of the last goal. */ last: string };
export type PenaltyRow = PenaltyTotal & { fanId: string; points: number };
/** Single shots are kept for the day only; the table needs just each fan's totals. */
export type PenaltyData = {
  off?: boolean;
  round: number;
  day: string;
  today: PenaltyShot[];
  totals: Record<string, PenaltyTotal>;
  /** Shots an admin gave to single fans on top of the usual ones, for one day. */
  extra?: { day: string; fans: Record<string, number> };
  /** The best ten of the finished rounds. */
  past?: { round: number; ended: string; top: PenaltyRow[] }[];
};

const add = (t: PenaltyTotal | undefined, s: PenaltyShot): PenaltyTotal => {
  const goal = s.result === "goal";
  return { shots: (t?.shots ?? 0) + 1, goals: (t?.goals ?? 0) + (goal ? 1 : 0), last: goal ? s.at : (t?.last ?? "") };
};

export function addShot(d: PenaltyData, shot: PenaltyShot, day: string): PenaltyData {
  return { ...d, day, today: [...(d.day === day ? d.today : []), shot], totals: { ...d.totals, [shot.fanId]: add(d.totals[shot.fanId], shot) } };
}

/** Best first: points, then fewer shots for them, then who got there first. */
export function penaltyTable(totals: PenaltyData["totals"]): PenaltyRow[] {
  return Object.entries(totals)
    .filter(([, t]) => t.goals > 0)
    .map(([fanId, t]) => ({ fanId, ...t, points: t.goals * GOAL_POINTS }))
    .sort((a, b) => b.points - a.points || a.shots - b.shots || a.last.localeCompare(b.last));
}

export function penaltyStats(totals: PenaltyData["totals"]) {
  let shots = 0;
  let goals = 0;
  for (const t of Object.values(totals)) {
    shots += t.shots;
    goals += t.goals;
  }
  return { shots, goals, percent: shots ? Math.round((goals / shots) * 100) : 0 };
}

/** The first version of the game (one shot a round) kept every shot with its round's number. */
export function upgradePenalty(old: { off?: boolean; round: number; shots: (PenaltyShot & { round: number })[] }, dayOf: (iso: string) => string): PenaltyData {
  let d: PenaltyData = { off: old.off, round: old.round, day: "", today: [], totals: {} };
  for (const { round, ...shot } of old.shots) if (round === old.round) d = addShot(d, shot, dayOf(shot.at));
  return d;
}
