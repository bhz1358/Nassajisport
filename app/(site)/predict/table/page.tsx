import { getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import Link from "@/lib/i18n/client";
import { currentFan } from "@/lib/fans";
import { getLeague } from "@/lib/league";
import { contestWeek, seasonTable, weekTable } from "@/lib/predictions";
import { Leaders } from "../ui";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("جدول مسابقهٔ پیش‌بینی");
  const description = tr("رتبه‌بندی هواداران در مسابقهٔ پیش‌بینی لیگ برتر نساجی اسپرت، هر هفته و کل فصل.");
  return { title, description, alternates: tr.alt("/predict/table/"), ...shareMeta({ tr, title, description, url: "/predict/table/" }) };
}

export default async function PredictTable({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const tr = await getTr();
  const sp = await searchParams;
  const league = getLeague();
  const weeks = [...new Set(league.fixtures.map((f) => f.round).filter((r): r is number => !!r))].sort((a, b) => a - b);
  const week = weeks.includes(Number(sp.week)) ? Number(sp.week) : undefined;
  const fan = await currentFan();
  const current = contestWeek(league.fixtures);
  const rows = week ? weekTable(week) : seasonTable();
  return (
    <div className="predict">
      <h1 className="page-title">{tr.rich("جدول مسابقهٔ پیش‌بینی {0}", <span className="muted">{week ? tr("هفتهٔ {0}", tr.num(week)) : tr("کل فصل")}</span>)}</h1>
      <nav className="predict-tabs" aria-label={tr("انتخاب جدول")}>
        <Link href="/predict/table/" className={!week ? "is-on" : ""}>{tr("کل فصل")}</Link>
        {weeks.filter((w) => !current || w <= current).reverse().slice(0, 8).map((w) => (
          <Link key={w} href={`/predict/table/?week=${w}`} className={w === week ? "is-on" : ""}>{tr.rich("هفتهٔ {0}", tr.num(w))}</Link>
        ))}
      </nav>
      <section className="panel predict-table">
        <Leaders rows={rows} me={fan?.id} empty={tr("هنوز امتیازی ثبت نشده است.")} />
      </section>
      <p className="panel-link"><Link href="/predict/">{tr("→ بازگشت به پیش‌بینی بازی‌ها")}</Link></p>
    </div>
  );
}
