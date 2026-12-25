import { useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { getLeague } from "@/lib/league";
import { isOpen } from "@/lib/predict-score";
import { contestWeek, weekFixtures } from "@/lib/predictions";

/** Home page invitation to this week's prediction contest. */
export function PredictBox() {
  const tr = useTr();
  const fixtures = getLeague().fixtures;
  const week = contestWeek(fixtures);
  if (!week) return null;
  const open = weekFixtures(week, fixtures).filter((f) => isOpen(f)).length;
  return (
    <Link href="/predict/" className="panel home-predict">
      <span className="home-predict-icon" aria-hidden="true">🎯</span>
      <span>
        <strong>{tr.rich("مسابقهٔ پیش‌بینی هفتهٔ {0}", tr.num(week))}</strong>
        <span>{open ? tr("{0} بازی منتظر پیش‌بینی شماست", tr.num(open)) : tr("نتایج و جدول برترین‌ها را ببینید")}</span>
      </span>
      <span className="btn btn-primary btn-sm">{open ? tr("پیش‌بینی") : tr("جدول")}</span>
    </Link>
  );
}
