import type { Metadata } from "next";
import Link from "next/link";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { faNum } from "@/lib/format";
import { fanStreak, getQuizAnswers, sampleQuestion, todayFor, weekStart } from "@/lib/quiz";
import { pointsFor, POINTS, quizTable, STREAK_BONUS, STREAK_EVERY, type QuizRow } from "@/lib/quiz-plan";
import { FanAvatar, Notice } from "../predict/ui";
import { Countdown } from "./countdown";
import { answerQuiz } from "./actions";

export const metadata: Metadata = {
  title: "چالش روزانهٔ نساجی‌شناسی",
  description: "هر روز یک سؤال دربارهٔ تاریخ نساجی مازندران، بازیکنان، مربیان و بازی‌های به‌یادماندنی؛ جواب درست امتیاز دارد.",
  alternates: { canonical: "/quiz/" },
};
export const dynamic = "force-dynamic";

const LETTERS = ["الف", "ب", "ج", "د"];

export default async function QuizPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const fan = await currentFan();
  const ready = fan && isRegistered(fan);
  const t = ready ? todayFor(fan) : undefined;
  const sample = ready ? undefined : sampleQuestion();
  const answers = getQuizAnswers();
  const week = quizTable(answers, weekStart());
  const all = quizTable(answers);
  const streak = ready ? fanStreak(fan.id) : 0;
  const shown = t ?? sample;

  return (
    <div className="quiz">
      <section className="panel quiz-intro">
        <h1>🧠 چالش روزانهٔ نساجی‌شناسی</h1>
        <p>هر روز یک سؤال دربارهٔ تاریخ نساجی، بازیکنان، مربیان و بازی‌های به‌یادماندنی. سؤال هر نفر با دیگران فرق دارد؛ فقط یک بار فرصت جواب دارید.</p>
        <ul className="quiz-rules">
          <li><b>{faNum(POINTS)} امتیاز</b> برای هر جواب درست</li>
          <li><b>{faNum(STREAK_BONUS)} امتیاز جایزه</b> در هر {faNum(STREAK_EVERY)} روز پشت سر هم جواب درست</li>
          <li>سؤال تازه هر شب ساعت ۰۰:۰۰ به وقت تهران</li>
        </ul>
      </section>

      <section className="panel quiz-today" id="today">
        <Notice sp={sp} />
        {!shown ? (
          <p className="muted">سؤال امروز به‌زودی…</p>
        ) : (
          <>
            <div className="quiz-q-head">
              <span>سؤال امروز</span>
              {ready && streak > 0 && <span className="quiz-streak">🔥 {faNum(streak)} روز پشت سر هم</span>}
            </div>
            <h2 className="quiz-q">{shown.q.q}</h2>
            {t?.answer ? (
              <Result t={t} points={pointsFor(answers, t.answer)} />
            ) : (
              <form action={answerQuiz} className="quiz-options">
                {shown.order.map((i, n) => (
                  <button key={i} type="submit" name="choice" value={i} className="quiz-option" disabled={!ready}>
                    <span className="quiz-letter">{LETTERS[n]}</span> {shown.q.options[i]}
                  </button>
                ))}
              </form>
            )}
            {!fan && (
              <div className="quiz-login">
                <p>برای جواب دادن و جمع کردن امتیاز وارد شوید (همان حساب مسابقهٔ پیش‌بینی؛ ثبت‌نام رایگان است).</p>
                <Link className="btn btn-primary" href="/predict/login/?next=/quiz/">ورود / ثبت‌نام رایگان</Link>
              </div>
            )}
            {fan && !ready && (
              <div className="quiz-login">
                <p>اول ثبت‌نام خود را کامل کنید.</p>
                <Link className="btn btn-primary" href="/predict/me/?welcome=1&next=%2Fquiz%2F">تکمیل ثبت‌نام</Link>
              </div>
            )}
          </>
        )}
      </section>

      <section className="panel">
        <h2>🏆 برترین‌های این هفته</h2>
        <Table rows={week} me={fan?.id} empty="این هفته هنوز کسی جواب درست نداده؛ اولین نفر باشید!" />
      </section>
      <section className="panel">
        <h2>جدول کل نساجی‌شناس‌ها</h2>
        <Table rows={all} me={fan?.id} empty="هنوز امتیازی ثبت نشده است." limit={20} />
      </section>
    </div>
  );
}

function Result({ t, points }: { t: NonNullable<ReturnType<typeof todayFor>>; points: number }) {
  const ok = t.answer!.ok;
  return (
    <div className={`quiz-result ${ok ? "is-ok" : "is-wrong"}`}>
      <ul className="quiz-options is-done">
        {t.order.map((i, n) => (
          <li key={i} className={`quiz-option${i === t.q.answer ? " is-right" : ""}${i === t.answer!.choice && !ok ? " is-chosen" : ""}`}>
            <span className="quiz-letter">{LETTERS[n]}</span> {t.q.options[i]}
            {i === t.q.answer && " ✓"}
          </li>
        ))}
      </ul>
      <p className="quiz-verdict">{ok ? `✅ آفرین! جواب درست بود؛ ${faNum(points)} امتیاز گرفتید.` : "❌ این بار نشد؛ جواب درست با رنگ سبز مشخص شده."}</p>
      {t.q.note && <p className="quiz-note">💡 {t.q.note}</p>}
      <p className="muted">
        سؤال بعدی تا <Countdown /> دیگر
      </p>
    </div>
  );
}

function Table({ rows, me, empty, limit = 10 }: { rows: QuizRow[]; me?: string; empty: string; limit?: number }) {
  const fans = new Map(getFans().filter((f) => !f.blocked).map((f) => [f.id, f]));
  const list = rows.filter((r) => fans.has(r.fanId) && r.points > 0);
  if (!list.length) return <p className="muted predict-empty">{empty}</p>;
  const mine = me ? list.findIndex((r) => r.fanId === me) : -1;
  const row = (r: QuizRow, i: number) => {
    const f = fans.get(r.fanId)!;
    return (
      <li key={r.fanId} className={r.fanId === me ? "is-me" : ""}>
        <span className={`leaders-rank${i < 3 ? ` top-${i + 1}` : ""}`}>{faNum(i + 1)}</span>
        <span className="leaders-name"><FanAvatar name={f.name} src={f.avatar} size={28} /> <span>{f.name}</span></span>
        <span className="leaders-exact">{faNum(r.right)} از {faNum(r.played)}</span>
        <strong className="leaders-pts">{faNum(r.points)}</strong>
      </li>
    );
  };
  return (
    <ol className="leaders">
      {list.slice(0, limit).map(row)}
      {mine >= limit && row(list[mine], mine)}
    </ol>
  );
}
