import { getTr, type Tr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "@/lib/i18n/client";
import { notFound } from "next/navigation";
import { Crest } from "../../components";
import { faNum } from "@/lib/format";
import { fixtureOf, getReport, siteTeam, type TeamSheet } from "@/lib/match-reports";
import { getCommentary } from "@/lib/match-commentary";
import { TeamSheetCard } from "../ui";
import { LiveRefresher } from "../../client";
import { fixtureKey } from "@/lib/predict-score";
import { ldJson, shareMeta, siteOrigin } from "@/lib/seo-site";

type Props = { params: Promise<{ id: string }> };

/** A side whose names were not read (only the photo is up) is left out. */
const hasNames = (s: TeamSheet) => s.starters.length + s.subs.length > 0;

const reportTitle = (tr: Tr, r: NonNullable<ReturnType<typeof getReport>>) =>
  tr("ترکیب {0} و {1}{2}", tr.x(r.home.team), tr.x(r.away.team), r.round ? tr(" (هفتهٔ {0})", tr.num(r.round)) : "");

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const r = getReport(decodeURIComponent((await params).id));
  if (!r) return {};
  const title = reportTitle(tr, r);
  const description = tr("ترکیب اصلی، ذخیره‌ها، کادر فنی و داوران بازی {0} - {1} در {2}.", tr.x(r.home.team), tr.x(r.away.team), tr.x(r.venue) || tr("لیگ برتر"));
  const url = `/match-reports/${encodeURIComponent(r.id)}/`;
  return {
    title,
    description,
    alternates: tr.alt(url),
    ...shareMeta({ tr, type: "article", title, description, url }),
  };
}

export default async function ReportPage({ params }: Props) {
  const tr = await getTr();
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
    name: `${tr.x(siteTeam(r.home.team))} - ${tr.x(siteTeam(r.away.team))}`,
    sport: "Soccer",
    startDate: date,
    eventStatus: "https://schema.org/EventScheduled",
    url: `${origin}/match-reports/${encodeURIComponent(r.id)}/`,
    ...(r.venue ? { location: { "@type": "Place", name: tr.x(r.venue) } } : {}),
    homeTeam: { "@type": "SportsTeam", name: tr.x(siteTeam(r.home.team)) },
    awayTeam: { "@type": "SportsTeam", name: tr.x(siteTeam(r.away.team)) },
    ...(r.competition ? { superEvent: { "@type": "SportsEvent", name: tr.x(r.competition) } } : {}),
  };
  return (
    <article className="report">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(event) }} />
      <p className="panel-link report-back"><Link href="/match-reports/">{tr("→ همهٔ گزارش‌ها")}</Link></p>
      <header className="panel report-head">
        <h1 className="sr-only">{reportTitle(tr, r)}</h1>
        <p className="report-kicker">
          {tr.x(r.competition) || tr("لیگ برتر")}
          {r.round ? tr(" · هفتهٔ {0}", tr.num(r.round)) : ""}
          {r.matchNo ? tr(" · بازی شمارهٔ {0}", tr.num(r.matchNo)) : ""}
        </p>
        <div className="report-score">
          <span className="report-team">
            <Crest team={siteTeam(r.home.team)} size={72} />
            <b>{tr.x(r.home.team)}</b>
            <small>{tr("میزبان")}</small>
          </span>
          <span className="report-result">
            {played ? (
              <strong dir="ltr">{tr.score(f!.homeScore!, f!.awayScore!)}</strong>
            ) : (
              <strong>{tr.time(date)}</strong>
            )}
            {f?.status === "live" && <small className="predict-live">{tr.rich("{0} زنده", <span className="live-dot" />)}</small>}
            {f?.status === "finished" && <small>{tr("پایان بازی")}</small>}
          </span>
          <span className="report-team">
            <Crest team={siteTeam(r.away.team)} size={72} />
            <b>{tr.x(r.away.team)}</b>
            <small>{tr("میهمان")}</small>
          </span>
        </div>
        <ul className="report-meta">
          <li>{tr.rich("📅 {0} {1}، ساعت {2}", tr.weekday(date), tr.date(date).replace(/^.*?(\S+)$/, "$1"), tr.time(date))}</li>
          {r.venue && <li>🏟️ {tr.x(r.venue)}{r.city ? tr("، {0}", tr.x(r.city)) : ""}</li>}
          {r.weather && <li>{tr.rich("🌤️ هوا: {0}", tr.x(r.weather))}</li>}
        </ul>
        {f && (
          <p className="report-story">
            <a href={`/story/?m=${encodeURIComponent(fixtureKey(f))}&download=1`} className="btn btn-primary btn-sm">{tr("📲 دانلود کارت استوری")}</a>
          </p>
        )}
      </header>

      {(hasNames(r.home) || hasNames(r.away)) && (
        <div className="report-sheets">
          {hasNames(r.home) && <TeamSheetCard sheet={r.home} side={tr("میزبان")} />}
          {hasNames(r.away) && <TeamSheetCard sheet={r.away} side={tr("میهمان")} />}
        </div>
      )}

      {r.officials.length > 0 && (
        <section className="panel report-officials">
          <h2>{tr("داوران و ناظران")}</h2>
          <dl>
            {r.officials.map((o, i) => (
              <div key={i}>
                <dt>{tr.x(o.role)}</dt>
                <dd>{tr.x(o.name)}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {inPlay && <LiveRefresher every={300} />}
      {(commentary.length > 0 || inPlay) && (
        <section className="panel report-commentary">
          <h2>{tr("گزارش متنی")}</h2>
          {inPlay && <p className="report-commentary-note">{tr.rich("{0} بازی در جریان است؛ گزارش هر ۵ دقیقه به‌روز می‌شود.", <span className="live-dot" />)}</p>}
          {!commentary.length && <p className="report-commentary-note">{tr("هنوز خطی نوشته نشده است.")}</p>}
          <ol>
            {commentary.map((l) => (
              <li key={l.id}>
                <time dateTime={l.at}>{tr.time(l.at)}</time>
                <p dir="auto">{tr.x(l.text)}</p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {r.sheetImage && (
        <section className="panel report-image">
          <h2>{hasNames(r.home) || hasNames(r.away) ? tr("برگهٔ رسمی گزارش مسابقه") : tr("ترکیب")}</h2>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <a href={r.sheetImage} target="_blank"><img src={r.sheetImage} alt={tr("برگهٔ گزارش {0} - {1}", r.home.team, r.away.team)} loading="lazy" /></a>
        </section>
      )}
    </article>
  );
}
