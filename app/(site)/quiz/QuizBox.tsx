import { getTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { currentFan, isRegistered } from "@/lib/fans";
import { fanStreak, getQuestions, todayFor } from "@/lib/quiz";

/** Home page invitation to today's quiz question. */
export async function QuizBox() {
  const tr = await getTr();
  if (!getQuestions().some((q) => !q.off)) return null;
  const fan = await currentFan();
  const t = fan && isRegistered(fan) ? todayFor(fan) : undefined;
  const streak = t ? fanStreak(fan!.id) : 0;
  const line = t?.answer
    ? `${t.answer.ok ? tr("جواب امروز درست بود ✅") : tr("جواب امروز را دادید")}${streak ? tr(" · 🔥 {0} روز", tr.num(streak)) : ""}`
    : tr("یک سؤال دربارهٔ تاریخ نساجی؛ جواب درست امتیاز دارد");
  return (
    <Link href="/quiz/" className="panel home-predict">
      <span className="home-predict-icon" aria-hidden="true">🧠</span>
      <span>
        <strong>{tr("چالش امروز نساجی‌شناسی")}</strong>
        <span>{line}</span>
      </span>
      <span className="btn btn-primary btn-sm">{t?.answer ? tr("جدول") : tr("جواب بده")}</span>
    </Link>
  );
}
