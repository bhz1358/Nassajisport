// The one-shot penalty game: rules only. The goal has six places, seen from behind the ball:
//   0 1 2   high: left, middle, right
//   3 4 5   low
// The keeper goes to a side by chance before the shot is known. A low shot on his side is always
// saved; a high one often gets past him, but may also go over the bar.

export type PenaltyResult = "goal" | "save" | "over";
export type PenaltyShot = { fanId: string; round: number; zone: number; keeper: number; result: PenaltyResult; at: string };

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

export function penaltyStats(shots: Pick<PenaltyShot, "result">[]) {
  const goals = shots.filter((s) => s.result === "goal").length;
  return { shots: shots.length, goals, percent: shots.length ? Math.round((goals / shots.length) * 100) : 0 };
}
