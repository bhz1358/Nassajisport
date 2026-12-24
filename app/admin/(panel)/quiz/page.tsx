import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { faNum } from "@/lib/format";
import { getQuestions, getQuizAnswers, today, weekStart } from "@/lib/quiz";
import { quizTable, type QuizQuestion } from "@/lib/quiz-plan";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { deleteQuizQuestion, saveQuizQuestion } from "./actions";

export const metadata: Metadata = { title: "چالش نساجی‌شناسی" };
export const dynamic = "force-dynamic";

export default async function QuizAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const questions = getQuestions();
  const answers = getQuizAnswers();
  const d = today();
  const todays = answers.filter((a) => a.day === d);
  const stats = new Map<string, { n: number; ok: number }>();
  for (const a of answers) {
    const s = stats.get(a.qid) ?? { n: 0, ok: 0 };
    s.n++;
    if (a.ok) s.ok++;
    stats.set(a.qid, s);
  }
  const names = new Map(getFans().map((f) => [f.id, f.name]));
  const week = quizTable(answers, weekStart()).slice(0, 5);
  const live = questions.filter((q) => !q.off).length;
  return (
    <>
      <PageHead title="چالش روزانهٔ نساجی‌شناسی">
        <Link className="a-btn" href="/quiz/" target="_blank">صفحهٔ چالش ↗</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        هر هوادار عضو، هر روز یک سؤال از این فهرست می‌گیرد؛ سؤالی که قبلاً از او پرسیده نشده، و سؤال هر نفر با دیگران فرق دارد. جواب درست {faNum(10)} امتیاز
        دارد و هر ۷ روز پشت سر هم جواب درست ۵ امتیاز جایزه. سؤال‌ها را قبل از انتشار یک بار بخوانید و اگر جوابی را دقیق نمی‌دانید، ویرایش یا خاموشش کنید.
        با {faNum(live)} سؤال فعال، هر هوادار تا {faNum(live)} روز سؤال تکراری نمی‌بیند.
      </p>
      <div className="a-stats">
        <div className="a-card a-stat"><strong>{faNum(live)}</strong><span>سؤال فعال (از {faNum(questions.length)})</span></div>
        <div className="a-card a-stat"><strong>{faNum(todays.length)}</strong><span>جواب امروز</span></div>
        <div className="a-card a-stat"><strong>{faNum(todays.filter((a) => a.ok).length)}</strong><span>جواب درست امروز</span></div>
        <div className="a-card a-stat"><strong>{faNum(new Set(answers.map((a) => a.fanId)).size)}</strong><span>شرکت‌کنندهٔ کل</span></div>
      </div>
      {week.length > 0 && (
        <div className="a-card">
          <strong>برترین‌های این هفته: </strong>
          {week.map((r, i) => `${faNum(i + 1)}. ${names.get(r.fanId) ?? "?"} (${faNum(r.points)})`).join("   ")}
        </div>
      )}

      <details className="a-card a-quiz-new">
        <summary>➕ افزودن سؤال تازه</summary>
        <QuestionForm />
      </details>

      <div className="a-quiz-list">
        {questions.map((q, i) => {
          const s = stats.get(q.id);
          return (
            <details key={q.id} id={`q-${q.id}`} className={`a-card a-quiz-item${q.off ? " is-off" : ""}`}>
              <summary>
                <span className="a-muted">{faNum(i + 1)}.</span> {q.q}
                <span className="a-muted">
                  {q.off ? " · خاموش" : ""} · {s ? `${faNum(s.n)} جواب، ٪${faNum(Math.round((s.ok / s.n) * 100))} درست` : "هنوز پرسیده نشده"}
                </span>
              </summary>
              <QuestionForm q={q} />
              <form action={deleteQuizQuestion}>
                <input type="hidden" name="id" value={q.id} />
                <SubmitButton className="a-btn a-btn-danger" confirm="این سؤال حذف شود؟">حذف سؤال</SubmitButton>
              </form>
            </details>
          );
        })}
      </div>
    </>
  );
}

function QuestionForm({ q }: { q?: QuizQuestion }) {
  return (
    <form action={saveQuizQuestion} className="a-quiz-form">
      {q && <input type="hidden" name="id" value={q.id} />}
      <label className="a-field">
        <span className="a-label">سؤال</span>
        <textarea name="q" defaultValue={q?.q} rows={2} maxLength={300} required />
      </label>
      <div className="a-quiz-opts">
        {[0, 1, 2, 3].map((i) => (
          <label key={i} className="a-quiz-opt">
            <input type="radio" name="answer" value={i} defaultChecked={q ? q.answer === i : i === 0} title="جواب درست" />
            <input name={`o${i}`} defaultValue={q?.options[i]} placeholder={`گزینهٔ ${faNum(i + 1)}`} maxLength={120} required />
          </label>
        ))}
      </div>
      <span className="a-hint">دایرهٔ کنار جواب درست را بزنید. ترتیب گزینه‌ها برای هر هوادار به‌هم ریخته می‌شود.</span>
      <label className="a-field">
        <span className="a-label">توضیح بعد از جواب (دلخواه)</span>
        <textarea name="note" defaultValue={q?.note} rows={2} maxLength={400} />
      </label>
      <label className="a-check">
        <input type="checkbox" name="off" defaultChecked={!!q?.off} /> خاموش (پرسیده نشود)
      </label>
      <SubmitButton>{q ? "ذخیره" : "افزودن سؤال"}</SubmitButton>
    </form>
  );
}
