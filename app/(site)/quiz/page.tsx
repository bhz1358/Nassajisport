import { useTr, getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "@/lib/i18n/client";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { fanStreak, getQuizAnswers, sampleQuestion, todayFor, weekStart } from "@/lib/quiz";
import { pointsFor, POINTS, quizTable, STREAK_BONUS, STREAK_EVERY, type QuizRow } from "@/lib/quiz-plan";
import { FanAvatar, Notice } from "../predict/ui";
import { Countdown } from "./countdown";
import { answerQuiz } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return {
  title: tr("چالش روزانهٔ نساجی‌شناسی"),
  description: tr("هر روز یک سؤال دربارهٔ تاریخ نساجی مازندران، بازیکنان، مربیان و بازی‌های به‌یادماندنی؛ جواب درست امتیاز دارد."),
  alternates: tr.alt("/quiz/"),
};
}
export const dynamic = "force-dynamic";

const LETTERS = { fa: ["الف", "ب", "ج", "د"], en: ["A", "B", "C", "D"], ar: ["أ", "ب", "ج", "د"] };

export default async function QuizPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const tr = await getTr();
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
        <h1>{tr("🧠 چالش روزانهٔ نساجی‌شناسی")}</h1>
        <p>{tr("هر روز یک سؤال دربارهٔ تاریخ نساجی، بازیکنان، مربیان و بازی‌های به‌یادماندنی. سؤال هر نفر با دیگران فرق دارد؛ فقط یک بار فرصت جواب دارید.")}</p>
        <ul className="quiz-rules">
          <li>{tr.rich("{0} برای هر جواب درست", <b>{tr.rich("{0} امتیاز", tr.num(POINTS))}</b>)}</li>
          <li>{tr.rich("{0} در هر {1} روز پشت سر هم جواب درست", <b>{tr.rich("{0} امتیاز جایزه", tr.num(STREAK_BONUS))}</b>, tr.num(STREAK_EVERY))}</li>
          <li>{tr("سؤال تازه هر شب ساعت ۰۰:۰۰ به وقت تهران")}</li>
        </ul>
      </section>

      <section className="panel quiz-today" id="today">
        <Notice sp={sp} />
        {!shown ? (
          <p className="muted">{tr("سؤال امروز به‌زودی…")}</p>
        ) : (
          <>
            <div className="quiz-q-head">
              <span>{tr("سؤال امروز")}</span>
              {ready && streak > 0 && <span className="quiz-streak">{tr.rich("🔥 {0} روز پشت سر هم", tr.num(streak))}</span>}
            </div>
            <h2 className="quiz-q">{tr.x(shown.q.q)}</h2>
            {t?.answer ? (
              <Result t={t} points={pointsFor(answers, t.answer)} />
            ) : (
              <form action={answerQuiz} className="quiz-options">
                {shown.order.map((i, n) => (
                  <button key={i} type="submit" name="choice" value={i} className="quiz-option" disabled={!ready}>
                    <span className="quiz-letter">{LETTERS[tr.lang][n]}</span> {tr.x(shown.q.options[i])}
                  </button>
                ))}
              </form>
            )}
            {!fan && (
              <div className="quiz-login">
                <p>{tr("برای جواب دادن و جمع کردن امتیاز وارد شوید (همان حساب مسابقهٔ پیش‌بینی؛ ثبت‌نام رایگان است).")}</p>
                <Link className="btn btn-primary" href="/predict/login/?next=/quiz/">{tr("ورود / ثبت‌نام رایگان")}</Link>
              </div>
            )}
            {fan && !ready && (
              <div className="quiz-login">
                <p>{tr("اول ثبت‌نام خود را کامل کنید.")}</p>
                <Link className="btn btn-primary" href="/predict/me/?welcome=1&next=%2Fquiz%2F">{tr("تکمیل ثبت‌نام")}</Link>
              </div>
            )}
          </>
        )}
      </section>

      <section className="panel">
        <h2>{tr("🏆 برترین‌های این هفته")}</h2>
        <Table rows={week} me={fan?.id} empty={tr("این هفته هنوز کسی جواب درست نداده؛ اولین نفر باشید!")} />
      </section>
      <section className="panel">
        <h2>{tr("جدول کل نساجی‌شناس‌ها")}</h2>
        <Table rows={all} me={fan?.id} empty={tr("هنوز امتیازی ثبت نشده است.")} limit={20} />
      </section>
    </div>
  );
}

function Result({ t, points }: { t: NonNullable<ReturnType<typeof todayFor>>; points: number }) {
  const tr = useTr();
  const ok = t.answer!.ok;
  return (
    <div className={`quiz-result ${ok ? "is-ok" : "is-wrong"}`}>
      <ul className="quiz-options is-done">
        {t.order.map((i, n) => (
          <li key={i} className={`quiz-option${i === t.q.answer ? " is-right" : ""}${i === t.answer!.choice && !ok ? " is-chosen" : ""}`}>
            <span className="quiz-letter">{LETTERS[tr.lang][n]}</span> {tr.x(t.q.options[i])}
            {i === t.q.answer && " ✓"}
          </li>
        ))}
      </ul>
      <p className="quiz-verdict">{ok ? tr("✅ آفرین! جواب درست بود؛ {0} امتیاز گرفتید.", tr.num(points)) : tr("❌ این بار نشد؛ جواب درست با رنگ سبز مشخص شده.")}</p>
      {t.q.note && <p className="quiz-note">💡 {tr.x(t.q.note)}</p>}
      <p className="muted">{tr.rich("سؤال بعدی تا {0} دیگر", <Countdown />)}</p>
    </div>
  );
}

function Table({ rows, me, empty, limit = 10 }: { rows: QuizRow[]; me?: string; empty: string; limit?: number }) {
  const tr = useTr();
  const fans = new Map(getFans().filter((f) => !f.blocked).map((f) => [f.id, f]));
  const list = rows.filter((r) => fans.has(r.fanId) && r.points > 0);
  if (!list.length) return <p className="muted predict-empty">{empty}</p>;
  const mine = me ? list.findIndex((r) => r.fanId === me) : -1;
  const row = (r: QuizRow, i: number) => {
    const f = fans.get(r.fanId)!;
    return (
      <li key={r.fanId} className={r.fanId === me ? "is-me" : ""}>
        <span className={`leaders-rank${i < 3 ? ` top-${i + 1}` : ""}`}>{tr.num(i + 1)}</span>
        <span className="leaders-name"><FanAvatar name={f.name} src={f.avatar} size={28} /> <span>{tr.fan(f.name)}</span></span>
        <span className="leaders-exact">{tr.rich("{0} از {1}", tr.num(r.right), tr.num(r.played))}</span>
        <strong className="leaders-pts">{tr.num(r.points)}</strong>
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
