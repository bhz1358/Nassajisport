import type { Fan } from "./fans";
import { pickQuestion, pointsFor, shuffledOrder, streakOf, type QuizAnswer, type QuizQuestion } from "./quiz-plan.ts";
import { QUIZ_SEED } from "./quiz-seed.ts";
import { tehranDay } from "./reminder-plan.ts";
import { readStore, writeStore } from "./store";

// Store of the daily Nassaji quiz. Questions start from lib/quiz-seed.ts and are edited in the
// panel; seed questions added in later versions arrive on their own (unless deleted in the panel).

type Bank = { questions: QuizQuestion[]; removed: string[] };
type Assign = Record<string, string>; // `${fanId}|${day}` → question id (kept as it was first shown)

const bank = () => readStore<Bank>("quiz-questions", () => ({ questions: [], removed: [] }));

export function getQuestions(): QuizQuestion[] {
  const b = bank();
  const have = new Set([...b.questions.map((q) => q.id), ...b.removed]);
  const fresh = QUIZ_SEED.filter((q) => !have.has(q.id));
  if (!fresh.length) return b.questions;
  const next = { ...b, questions: [...b.questions, ...fresh] };
  writeStore("quiz-questions", next);
  return next.questions;
}

export function saveQuestion(q: QuizQuestion) {
  const list = getQuestions();
  const b = bank();
  writeStore("quiz-questions", { ...b, questions: list.some((x) => x.id === q.id) ? list.map((x) => (x.id === q.id ? q : x)) : [...list, q] });
}

export function deleteQuestion(id: string) {
  const b = bank();
  writeStore("quiz-questions", { questions: getQuestions().filter((q) => q.id !== id), removed: [...new Set([...b.removed, id])] });
}

export const getQuizAnswers = () => readStore<QuizAnswer[]>("quiz-answers", () => []);
const assignments = () => readStore<Assign>("quiz-assign", () => ({}));

export const today = () => tehranDay(Date.now());

/** The fan's question today (fixed once shown), the answers' order, and their answer if given. */
export function todayFor(fan: Pick<Fan, "id">, day = today()) {
  const questions = getQuestions();
  const answers = getQuizAnswers();
  const key = `${fan.id}|${day}`;
  const assign = assignments();
  let q = questions.find((x) => x.id === assign[key]);
  if (!q) {
    const asked = new Set(answers.filter((a) => a.fanId === fan.id).map((a) => a.qid));
    q = pickQuestion(questions, asked, key);
    if (!q) return undefined;
    // Keep two weeks of assignments.
    const keep = tehranDay(Date.now() - 14 * 86_400_000);
    writeStore("quiz-assign", { ...Object.fromEntries(Object.entries(assign).filter(([k]) => k.split("|")[1] >= keep)), [key]: q.id });
  }
  const answer = answers.find((a) => a.fanId === fan.id && a.day === day);
  return { q, order: shuffledOrder(q.options.length, key), answer, day };
}

/** A question to show visitors who aren't signed in (the same for everyone that day). */
export function sampleQuestion(day = today()) {
  const q = pickQuestion(getQuestions(), new Set(), `visitor|${day}`);
  return q && { q, order: shuffledOrder(q.options.length, `visitor|${day}`) };
}

/** Saves the fan's answer to today's question; returns it, or an error message. */
export function answerToday(fan: Pick<Fan, "id">, choice: number): { answer: QuizAnswer; points: number } | { error: string } {
  const t = todayFor(fan);
  if (!t) return { error: "امروز سؤالی نیست." };
  if (t.answer) return { error: "به سؤال امروز جواب داده‌اید؛ فردا سؤال تازه منتظر شماست." };
  if (!Number.isInteger(choice) || choice < 0 || choice >= t.q.options.length) return { error: "یکی از گزینه‌ها را انتخاب کنید." };
  const answer: QuizAnswer = { fanId: fan.id, day: t.day, qid: t.q.id, choice, ok: choice === t.q.answer, at: new Date().toISOString() };
  const all = [...getQuizAnswers(), answer];
  writeStore("quiz-answers", all);
  return { answer, points: pointsFor(all, answer) };
}

export const fanStreak = (fanId: string) => streakOf(getQuizAnswers(), fanId, today());

/** First day (Tehran) of the current week, Saturday. */
export function weekStart(now = Date.now()) {
  for (let i = 0; i < 7; i++) {
    const t = now - i * 86_400_000;
    const wd = new Date(t).toLocaleDateString("en-US", { timeZone: "Asia/Tehran", weekday: "short" });
    if (wd === "Sat") return tehranDay(t);
  }
  return tehranDay(now);
}

type Seen = Record<string, "seen" | "skip">; // `${fanId}|${day}`
const seenStore = () => readStore<Seen>("quiz-seen", () => ({}));

/** The daily pop-up was already shown to this fan today (on any device). */
export const popupSeen = (fanId: string, day = today()) => !!seenStore()[`${fanId}|${day}`];

/** Notes that today's pop-up was shown ("seen") or that the fan skipped the question ("skip"). */
export function markPopup(fanId: string, kind: "seen" | "skip", day = today()) {
  const keep = tehranDay(Date.now() - 7 * 86_400_000);
  const s = seenStore();
  if (s[`${fanId}|${day}`] === kind) return;
  writeStore("quiz-seen", { ...Object.fromEntries(Object.entries(s).filter(([k]) => k.split("|")[1] >= keep)), [`${fanId}|${day}`]: kind });
}

/** Today's question for the pop-up, unless it was answered or the pop-up was already shown today. */
export function popupQuestion(fan: Pick<Fan, "id">) {
  if (popupSeen(fan.id)) return undefined;
  const t = todayFor(fan);
  if (!t || t.answer) return undefined;
  return { q: t.q.q, options: t.order.map((i) => ({ i, text: t.q.options[i] })) };
}
