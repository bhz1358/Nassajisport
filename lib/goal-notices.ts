// While a Nassaji match is on: every goal, for or against, goes to the app's users as a notification.

import { getLeague } from "./league";
import { fixtureOf, getReports } from "./match-reports";
import { goalStep, goalText, inGoalWindow, type GoalState } from "./goal-watch.ts";
import { addNotice, deleteNotice } from "./notices";
import { fixtureKey } from "./predict-score";
import { HOME_TEAM } from "./site";
import { readStore, writeStore } from "./store";
import type { Fixture } from "./types";

type Watched = GoalState & { sent: { id: number; ours: number; theirs: number }[] };
const STORE = "goal-notices";

const clubMatches = () => getLeague().fixtures.filter((f) => f.home === HOME_TEAM || f.away === HOME_TEAM);

/** Compares the scores with what was announced. Called every minute and after each look at the live scores. */
export function checkGoals(now = Date.now()) {
  const all = { ...readStore<Record<string, Watched>>(STORE, () => ({})) };
  for (const f of clubMatches().filter((x) => inGoalWindow(x, now))) {
    const key = fixtureKey(f);
    const prev = all[key];
    const { state, news, corrected } = goalStep(prev, f, HOME_TEAM, now);
    if (!state) continue;
    let sent = prev?.sent ?? [];
    if (news) {
      const report = getReports().find((r) => {
        const x = fixtureOf(r);
        return x && fixtureKey(x) === key;
      });
      const n = addNotice({
        ...goalText(news, f),
        url: report ? `/match-reports/${encodeURIComponent(report.id)}/` : "/",
        by: "پخش زنده",
        // A goal is no news the next morning.
        until: new Date(Date.parse(f.date) + 4 * 3_600_000).toISOString(),
      });
      sent = [...sent, { id: n.id, ours: news.ours, theirs: news.theirs }];
    }
    if (corrected) {
      // Taken back: phones that haven't fetched it yet won't get it.
      const wrong = (s: { ours: number; theirs: number }) => s.ours > state.ours || s.theirs > state.theirs;
      sent.filter(wrong).forEach((s) => deleteNotice(s.id));
      sent = sent.filter((s) => !wrong(s));
    }
    const next: Watched = { ...state, sent };
    if (JSON.stringify(next) !== JSON.stringify(prev)) {
      all[key] = next;
      writeStore(STORE, Object.fromEntries(Object.entries(all).slice(-10)));
    }
  }
}

/** Is a Nassaji match about to start or on? Then phones ask for news more often (app 1.5+). */
export const matchOn = (now = Date.now()) =>
  clubMatches().some((f: Fixture) => {
    const t = Date.parse(f.date);
    return f.status !== "finished" && now >= t - 20 * 60_000 && now <= t + 150 * 60_000;
  });
