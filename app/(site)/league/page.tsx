import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import { AdSlot } from "../ad-slot";
import { FixtureRow, MatchHero, SampleNotice, SectionHeader, StandingsTable } from "../components";
import { faNum } from "@/lib/format";
import { LiveNow, WeekSchedule } from "../week-schedule";
import { getClubMatch, getLeague } from "@/lib/league";
import { withResultForm } from "@/lib/results-table";

export function generateMetadata(): Metadata {
  const title = "جدول لیگ برتر فوتبال ایران، نتایج و برنامهٔ بازی‌ها";
  const description = "جدول رده‌بندی لیگ برتر فوتبال ایران، نتایج زنده، برنامهٔ هفته‌های لیگ و جایگاه نساجی مازندران، به‌روز بعد از هر بازی.";
  return { title, description, alternates: { canonical: "/league/" }, ...shareMeta({ title, description, url: "/league/" }) };
}

export default async function LeaguePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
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
        <SampleNotice>نتایج و جدول این صفحه نمونه است. بعد از انتخاب سرویس نتایج زنده، این صفحه خودکار به‌روز می‌شود.</SampleNotice>
      )}
      <h1 className="page-title">
        {league.competition} <span className="muted">فصل {league.season}</span>
      </h1>
      {clubMatch && (
        <div className="league-hero">
          <MatchHero f={clubMatch} competition={league.competition} />
        </div>
      )}
      <div className="league-grid">
        <section className="panel">
          <SectionHeader title="جدول لیگ" />
          <div className="table-scroll">
            <StandingsTable rows={withResultForm(league.standings, league.fixtures)} />
          </div>
          <p className="legend releg-legend"><span className="releg-arrow">▼</span> چهار تیم آخر جدول به لیگ دسته اول سقوط می‌کنند.</p>
          {league.standings.some((r) => r.deducted) && (
            <p className="legend">
              {league.standings
                .filter((r) => r.deducted)
                .map((r) => `${r.team}: ${faNum(r.deducted!)} امتیاز کسر شده`)
                .join("، ")}
            </p>
          )}
          <p className="legend">
            <span className="form-W">ب</span> برد <span className="form-D">م</span> مساوی <span className="form-L">ش</span> شکست
          </p>
        </section>
        <div className="stack">
          {live.length > 0 && (
            <section className="panel">
              <SectionHeader
                title={
                  <>
                    <span className="live-dot" /> در جریان
                  </>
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
            <SectionHeader title="برنامه و نتایج هفته‌ها" />
            <WeekSchedule fixtures={league.fixtures} week={week} totalWeeks={totalWeeks} basePath="/league/" />
          </section>
        </div>
      </div>
    </>
  );
}
