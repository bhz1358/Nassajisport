import { useTr, getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import Link from "@/lib/i18n/client";
import { Crest } from "../components";
import { fixtureOf, getReports, siteTeam } from "@/lib/match-reports";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("گزارش بازی‌ها");
  const description = tr("ترکیب دو تیم، ذخیره‌ها، کادر فنی و داوران بازی‌های نساجی مازندران در لیگ برتر، هفته به هفته.");
  return { title, description, alternates: tr.alt("/match-reports/"), ...shareMeta({ tr, title, description, url: "/match-reports/" }) };
}

export default function ReportsPage() {
  const tr = useTr();
  const reports = [...getReports()].sort((a, b) => (b.round ?? 0) - (a.round ?? 0) || b.date.localeCompare(a.date));
  return (
    <div className="reports">
      <h1 className="page-title">{tr("گزارش بازی‌ها")}</h1>
      {reports.length === 0 && <p className="panel muted">{tr("هنوز گزارشی ثبت نشده است.")}</p>}
      <ul className="report-cards">
        {reports.map((r) => {
          const f = fixtureOf(r);
          const played = f?.status === "finished" && f.homeScore != null;
          return (
            <li key={r.id}>
              <Link href={`/match-reports/${encodeURIComponent(r.id)}/`} className="panel report-card">
                <span className="report-card-week">{r.round ? tr("هفتهٔ {0}", tr.num(r.round)) : tr("بازی")}</span>
                <span className="report-card-teams">
                  <span><Crest team={siteTeam(r.home.team)} size={36} /> {tr.x(r.home.team)}</span>
                  <b dir="ltr">{played ? tr.score(f!.homeScore!, f!.awayScore!) : "–"}</b>
                  <span>{tr.x(r.away.team)} <Crest team={siteTeam(r.away.team)} size={36} /></span>
                </span>
                <span className="muted report-card-meta">{tr.date(f?.date ?? r.date)}{r.venue ? ` · ${tr.x(r.venue)}` : ""}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
