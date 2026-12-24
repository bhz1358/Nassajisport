import Link from "next/link";
import { currentFan, isRegistered } from "@/lib/fans";
import { faNum } from "@/lib/format";
import { fanStreak, getQuestions, todayFor } from "@/lib/quiz";

/** Home page invitation to today's quiz question. */
export async function QuizBox() {
  if (!getQuestions().some((q) => !q.off)) return null;
  const fan = await currentFan();
  const t = fan && isRegistered(fan) ? todayFor(fan) : undefined;
  const streak = t ? fanStreak(fan!.id) : 0;
  const line = t?.answer
    ? `${t.answer.ok ? "جواب امروز درست بود ✅" : "جواب امروز را دادید"}${streak ? ` · 🔥 ${faNum(streak)} روز` : ""}`
    : "یک سؤال دربارهٔ تاریخ نساجی؛ جواب درست امتیاز دارد";
  return (
    <Link href="/quiz/" className="panel home-predict">
      <span className="home-predict-icon" aria-hidden="true">🧠</span>
      <span>
        <strong>چالش امروز نساجی‌شناسی</strong>
        <span>{line}</span>
      </span>
      <span className="btn btn-primary btn-sm">{t?.answer ? "جدول" : "جواب بده"}</span>
    </Link>
  );
}
