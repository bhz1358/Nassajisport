import { getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import { AdSlot } from "../ad-slot";
import { FixtureRow, MatchHero, SampleNotice, SectionHeader, StandingsTable } from "../components";
import { LiveNow, WeekSchedule } from "../week-schedule";
import { getClubMatch, getLeague } from "@/lib/league";
import { withResultForm } from "@/lib/results-table";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("جدول لیگ برتر فوتبال ایران، نتایج و برنامهٔ بازی‌ها");
  const description = tr("جدول رده‌بندی لیگ برتر فوتبال ایران، نتایج زنده، برنامهٔ هفته‌های لیگ و جایگاه نساجی مازندران، به‌روز بعد از هر بازی.");
  return { title, description, alternates: tr.alt("/league/"), ...shareMeta({ tr, title, description, url: "/league/" }) };
}

export default async function LeaguePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const tr = await getTr();
  const league = getLeague();
  const week = Number((await searchParams).week) || undefined;
  // A double round-robin: every team meets every other twice.
  const totalWeeks = Math.max(0, (league.standings.length - 1) * 2);
  const clubMatch = getClubMatch(league);
  const live = league.fixtures.filter((f) => f.status === "live");

  return (
    <>
      <LiveNow fixtures={league.fixtures} />
      <AdSlot slot={1} className="pbox-top" />
      {league.isSample && (
        <SampleNotice>{tr("نتایج و جدول این صفحه نمونه است. بعد از انتخاب سرویس نتایج زنده، این صفحه خودکار به‌روز می‌شود.")}</SampleNotice>
      )}
      <h1 className="page-title">
        {tr.x(league.competition)} <span className="muted">{tr.rich("فصل {0}", tr.digits(league.season))}</span>
      </h1>
      {clubMatch && (
        <div className="league-hero">
          <MatchHero f={clubMatch} competition={tr.x(league.competition)} />
        </div>
      )}
      <div className="league-grid">
        <section className="panel">
          <SectionHeader title={tr("جدول لیگ")} />
          <div className="table-scroll">
            <StandingsTable rows={withResultForm(league.standings, league.fixtures)} />
          </div>
          <p className="legend releg-legend">{tr.rich("{0} چهار تیم آخر جدول به لیگ دسته اول سقوط می‌کنند.", <span className="releg-arrow">▼</span>)}</p>
          {league.standings.some((r) => r.deducted) && (
            <p className="legend">
              {league.standings
                .filter((r) => r.deducted)
                .map((r) => tr("{0}: {1} امتیاز کسر شده", tr.x(r.team), tr.num(r.deducted!)))
                .join(tr("، "))}
            </p>
          )}
          <p className="legend">{tr.rich("{0} برد {1} مساوی {2} شکست", <span className="form-W">{tr("ب")}</span>, <span className="form-D">{tr("م")}</span>, <span className="form-L">{tr("ش")}</span>)}</p>
        </section>
        <div className="stack">
          {live.length > 0 && (
            <section className="panel">
              <SectionHeader
                title={
                  <>{tr.rich("{0} در جریان", <span className="live-dot" />)}</>
                }
              />
              <ul className="fixtures">
                {live.map((f, i) => (
                  <FixtureRow key={i} f={f} />
                ))}
              </ul>
            </section>
          )}
          <section className="panel" id="schedule">
            <SectionHeader title={tr("برنامه و نتایج هفته‌ها")} />
            <WeekSchedule fixtures={league.fixtures} week={week} totalWeeks={totalWeeks} basePath="/league/" />
          </section>
        </div>
      </div>
    </>
  );
}
