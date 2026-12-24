// «چالش روزانهٔ نساجی‌شناسی»: which question each fan gets, and the points. Pure functions.

export type QuizQuestion = {
  id: string;
  q: string;
  /** Four answers; `answer` is the index of the right one. */
  options: string[];
  answer: number;
  /** Shown after answering (a sentence of background). */
  note?: string;
  /** Hidden questions are never asked. */
  off?: boolean;
};

export type QuizAnswer = { fanId: string; day: string; qid: string; choice: number; ok: boolean; at: string };

export const POINTS = 10;
/** Extra points on every 7th day in a row with a right answer. */
export const STREAK_BONUS = 5;
export const STREAK_EVERY = 7;

/** A small, stable hash (FNV-1a) of a string. */
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Today's question for a fan: one they haven't been asked yet (all of them again once every one
 * has been asked), chosen by the fan and the day, so fans get different questions on the same day.
 */
export function pickQuestion(questions: QuizQuestion[], asked: Set<string>, key: string): QuizQuestion | undefined {
  const live = questions.filter((q) => !q.off && q.options.length >= 2);
  const fresh = live.filter((q) => !asked.has(q.id));
  const pool = fresh.length ? fresh : live;
  if (!pool.length) return undefined;
  return pool[hash(key) % pool.length];
}

/** The answers in an order of their own for this fan and day (indexes into options). */
export function shuffledOrder(n: number, key: string) {
  const order = [...Array(n).keys()];
  let seed = hash(key) || 1;
  for (let i = n - 1; i > 0; i--) {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) >>> 0;
    const j = seed % (i + 1);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

const prevDay = (day: string) => new Date(Date.parse(`${day}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);

/** Days in a row, ending on `day` (or the day before, if today isn't answered yet), with a right answer. */
export function streakOf(answers: QuizAnswer[], fanId: string, day: string) {
  const ok = new Set(answers.filter((a) => a.fanId === fanId && a.ok).map((a) => a.day));
  let d = ok.has(day) ? day : prevDay(day);
  let n = 0;
  while (ok.has(d)) {
    n++;
    d = prevDay(d);
  }
  return n;
}

/** Points of one answer: POINTS if right, plus the streak bonus on every STREAK_EVERY-th day in a row. */
export function pointsFor(answers: QuizAnswer[], a: QuizAnswer) {
  if (!a.ok) return 0;
  const before = answers.filter((x) => x.fanId === a.fanId && x.day < a.day);
  const streak = streakOf([...before, a], a.fanId, a.day);
  return POINTS + (streak % STREAK_EVERY === 0 ? STREAK_BONUS : 0);
}

export type QuizRow = { fanId: string; points: number; right: number; played: number };

/** Table of fans by points (answers from `from` on, Tehran days), most points first. */
export function quizTable(answers: QuizAnswer[], from = "") {
  const rows = new Map<string, QuizRow>();
  for (const a of answers) {
    if (a.day < from) continue;
    const r = rows.get(a.fanId) ?? { fanId: a.fanId, points: 0, right: 0, played: 0 };
    r.played++;
    if (a.ok) r.right++;
    r.points += pointsFor(answers, a);
    rows.set(a.fanId, r);
  }
  return [...rows.values()].sort((x, y) => y.points - x.points || y.right - x.right || x.played - y.played);
}
