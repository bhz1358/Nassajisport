// When does a change in a match's score mean a goal? Pure functions (lib/goal-notices.ts sends).

import type { Fixture } from "./types";

/** The score fans know about. `low`: since when the feed shows less than that (a goal taken back, or a slip). */
export type GoalState = { ours: number; theirs: number; low?: number };
export type GoalNews = { scored: number; conceded: number; ours: number; theirs: number };

const MIN = 60_000;
/** From half an hour before kick-off until well after the end. */
export const inGoalWindow = (f: Pick<Fixture, "date">, now: number) => now >= Date.parse(f.date) - 30 * MIN && now <= Date.parse(f.date) + 210 * MIN;

export function goalStep(prev: GoalState | undefined, f: Fixture, team: string, now: number): { state?: GoalState; news?: GoalNews; corrected?: boolean } {
  if (!inGoalWindow(f, now)) return { state: prev };
  if (f.status === "scheduled" || f.homeScore == null || f.awayScore == null) return { state: prev ?? { ours: 0, theirs: 0 } };
  const [ours, theirs] = f.home === team ? [f.homeScore, f.awayScore] : [f.awayScore, f.homeScore];
  // First seen well into the match (the server was down): the goals so far are old news.
  if (!prev && (f.status !== "live" || now > Date.parse(f.date) + 20 * MIN)) return { state: { ours, theirs } };
  const p = prev ?? { ours: 0, theirs: 0 };
  const scored = Math.max(0, ours - p.ours);
  const conceded = Math.max(0, theirs - p.theirs);
  if (scored || conceded) return { state: { ours, theirs }, news: { scored, conceded, ours, theirs } };
  if (ours === p.ours && theirs === p.theirs) return { state: { ours, theirs } };
  // Lower than announced: believed only when it stays so for three minutes.
  if (p.low === undefined) return { state: { ...p, low: now } };
  if (now - p.low < 3 * MIN) return { state: p };
  return { state: { ours, theirs }, corrected: true };
}

const fa = (n: number) => n.toLocaleString("fa-IR");

export function goalText(n: GoalNews, f: Fixture): { title: string; body: string } {
  const title =
    n.scored && n.conceded
      ? "⚽ نساجی گل زد و گل خورد"
      : n.scored
        ? n.scored > 1 ? `⚽ نساجی ${fa(n.scored)} گل زد!` : "⚽ نساجی گل زد!"
        : n.conceded > 1 ? `🥅 نساجی ${fa(n.conceded)} گل خورد` : "🥅 نساجی گل خورد";
  const when = f.status === "finished" ? "پایان بازی" : f.minute ? `دقیقهٔ ${fa(f.minute)}` : f.liveLabel;
  return { title, body: `نتیجه: ${f.home} ${fa(f.homeScore!)}، ${f.away} ${fa(f.awayScore!)}${when ? ` (${when})` : ""}` };
}
