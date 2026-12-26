// Which match of the club to show, without the store (tested in test/club-match.test.mjs).
import { HOME_TEAM } from "./site.ts";
import type { Fixture, LeagueData } from "./types";

type Fixtures = Pick<LeagueData, "fixtures">;
const involvesClub = (f: Fixture) => f.home === HOME_TEAM || f.away === HOME_TEAM;

/** The club's live match, else its next one. */
export function getNextClubMatch(league: Fixtures): Fixture | undefined {
  const mine = league.fixtures.filter(involvesClub);
  return (
    mine.find((f) => f.status === "live") ??
    mine.filter((f) => f.status === "scheduled").sort((a, b) => a.date.localeCompare(b.date))[0]
  );
}

const HOUR = 3_600_000;
/** A finished match stays in the home page's match bar this long after its kick-off. */
const RESULT_HOURS = 48;

/** The club's match to show first: the live one, a result until a day before the next match, else the next. */
export function barMatch(league: Fixtures, now = Date.now()): Fixture | undefined {
  const next = getNextClubMatch(league);
  if (next?.status === "live") return next;
  const last = league.fixtures
    .filter((f) => involvesClub(f) && f.status === "finished" && now - Date.parse(f.date) < RESULT_HOURS * HOUR && Date.parse(f.date) <= now)
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  return last && !(next && Date.parse(next.date) - now < 24 * HOUR) ? last : next;
}

/** Days, hours and minutes until a date; undefined once it has passed. */
export function timeLeft(date: string, now = Date.now()) {
  const min = Math.ceil((Date.parse(date) - now) / 60_000);
  if (!(min > 0)) return undefined;
  return { days: Math.floor(min / 1440), hours: Math.floor((min % 1440) / 60), minutes: min % 60 };
}
