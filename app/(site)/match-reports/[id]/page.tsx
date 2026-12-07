import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Crest } from "../../components";
import { faDate, faNum, faTime, faWeekday } from "@/lib/format";
import { fixtureOf, getReport, siteTeam } from "@/lib/match-reports";
import { getCommentary } from "@/lib/match-commentary";
import { TeamSheetCard } from "../ui";
import { LiveRefresher } from "../../client";
import { fixtureKey } from "@/lib/predict-score";
import { ldJson, shareMeta, siteOrigin } from "@/lib/seo-site";

type Props = { params: Promise<{ id: string }> };

const reportTitle = (r: NonNullable<ReturnType<typeof getReport>>) => `ترکیب ${r.home.team} و ${r.away.team}${r.round ? ` (هفتهٔ ${faNum(r.round)})` : ""}`;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = getReport(decodeURIComponent((await params).id));
  if (!r) return {};
  const title = reportTitle(r);
  const description = `ترکیب اصلی، ذخیره‌ها، کادر فنی و داوران بازی ${r.home.team} - ${r.away.team} در ${r.venue ?? "لیگ برتر"}.`;
  const url = `/match-reports/${encodeURIComponent(r.id)}/`;
  return {
    title,
    description,
    alternates: { canonical: url },
    ...shareMeta({ type: "article", title, description, url }),
  };
}

export default async function ReportPage({ params }: Props) {
  const r = getReport(decodeURIComponent((await params).id));
  if (!r) notFound();
  const f = fixtureOf(r);
  const date = f?.date ?? r.date;
  const commentary = getCommentary(f);
  // From kick-off to the final whistle the page reloads its data every 5 minutes, as often as the
  // channel is read, so new #گزارش_متنی lines appear without reloading.
  const kickoff = Date.parse(date);
  const inPlay = f?.status === "live" || (f?.status !== "finished" && Date.now() >= kickoff && Date.now() <= kickoff + 2.5 * 3_600_000);
  const played = f && f.status !== "scheduled" && f.homeScore != null;
  const origin = await siteOrigin();
  const event = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: `${siteTeam(r.home.team)} - ${siteTeam(r.away.team)}`,
    sport: "Soccer",
    startDate: date,
    eventStatus: "https://schema.org/EventScheduled",
    url: `${origin}/match-reports/${encodeURIComponent(r.id)}/`,
    ...(r.venue ? { location: { "@type": "Place", name: r.venue } } : {}),
    homeTeam: { "@type": "SportsTeam", name: siteTeam(r.home.team) },
    awayTeam: { "@type": "SportsTeam", name: siteTeam(r.away.team) },
    ...(r.competition ? { superEvent: { "@type": "SportsEvent", name: r.competition } } : {}),
  };
  return (
    <article className="report">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(event) }} />
      <p className="panel-link report-back"><Link href="/match-reports/">→ همهٔ گزارش‌ها</Link></p>
      <header className="panel report-head">
        <h1 className="sr-only">{reportTitle(r)}</h1>
        <p className="report-kicker">
          {r.competition ?? "لیگ برتر"}
          {r.round ? ` · هفتهٔ ${faNum(r.round)}` : ""}
          {r.matchNo ? ` · بازی شمارهٔ ${faNum(r.matchNo)}` : ""}
        </p>
        <div className="report-score">
          <span className="report-team">
            <Crest team={siteTeam(r.home.team)} size={72} />
            <b>{r.home.team}</b>
            <small>میزبان</small>
          </span>
          <span className="report-result">
            {played ? (
              <strong dir="ltr">{faNum(f!.awayScore!)} - {faNum(f!.homeScore!)}</strong>
            ) : (
              <strong>{faTime(date)}</strong>
            )}
            {f?.status === "live" && <small className="predict-live"><span className="live-dot" /> زنده</small>}
            {f?.status === "finished" && <small>پایان بازی</small>}
          </span>
          <span className="report-team">
            <Crest team={siteTeam(r.away.team)} size={72} />
            <b>{r.away.team}</b>
            <small>میهمان</small>
          </span>
        </div>
        <ul className="report-meta">
          <li>📅 {faWeekday(date)} {faDate(date).replace(/^.*?(\S+)$/, "$1")}، ساعت {faTime(date)}</li>
          {r.venue && <li>🏟️ {r.venue}{r.city ? `، ${r.city}` : ""}</li>}
          {r.weather && <li>🌤️ هوا: {r.weather}</li>}
        </ul>
        {f && (
          <p className="report-story">
            <a href={`/story/?m=${encodeURIComponent(fixtureKey(f))}&download=1`} className="btn btn-primary btn-sm">📲 دانلود کارت استوری</a>
          </p>
        )}
      </header>

      <div className="report-sheets">
        <TeamSheetCard sheet={r.home} side="میزبان" />
        <TeamSheetCard sheet={r.away} side="میهمان" />
      </div>

      {r.officials.length > 0 && (
        <section className="panel report-officials">
          <h2>داوران و ناظران</h2>
          <dl>
            {r.officials.map((o, i) => (
              <div key={i}>
                <dt>{o.role}</dt>
                <dd>{o.name}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {inPlay && <LiveRefresher every={300} />}
      {(commentary.length > 0 || inPlay) && (
        <section className="panel report-commentary">
          <h2>گزارش متنی</h2>
          {inPlay && <p className="report-commentary-note"><span className="live-dot" /> بازی در جریان است؛ گزارش هر ۵ دقیقه به‌روز می‌شود.</p>}
          {!commentary.length && <p className="report-commentary-note">هنوز خطی نوشته نشده است.</p>}
          <ol>
            {commentary.map((l) => (
              <li key={l.id}>
                <time dateTime={l.at}>{faTime(l.at)}</time>
                <p>{l.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {r.sheetImage && (
        <section className="panel report-image">
          <h2>برگهٔ رسمی گزارش مسابقه</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href={r.sheetImage} target="_blank"><img src={r.sheetImage} alt={`برگهٔ گزارش ${r.home.team} - ${r.away.team}`} loading="lazy" /></a>
        </section>
      )}
    </article>
  );
}
