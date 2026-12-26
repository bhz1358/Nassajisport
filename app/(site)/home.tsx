import { type Tr, useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { categoryName } from "@/lib/content";
import { VIDEO_CATEGORY, HOME_TEAM } from "@/lib/site";
import { barMatch, getLeague, tableAroundClub, timeLeft } from "@/lib/league";
import { contestWeek, weekFixtures } from "@/lib/predictions";
import { isOpen } from "@/lib/predict-score";
import { currentPoll, isOpenPoll, openDuePolls } from "@/lib/ratings";
import { bannerSrcSet, bannerUrl, getSettings } from "@/lib/settings";
import { readingMinutes } from "@/lib/format";
import type { Fixture, Post } from "@/lib/types";
import { Crest, PlayIcon, Thumb } from "./components";

// The parts of the home page. Order and reasons: the match first, then the news, then the fans.

/* ---------- The match bar ---------- */

const isClub = (f: Fixture) => f.home === HOME_TEAM || f.away === HOME_TEAM;

/** «۴ روز و ۶ ساعت» until the match; nothing once its time has come. */
function countdown(tr: Tr, date: string) {
  const left = timeLeft(date);
  if (!left) return undefined;
  const { days, hours, minutes } = left;
  if (days && !hours) return tr("{0} روز مانده", tr.num(days));
  if (days) return tr("{0} روز و {1} ساعت", tr.num(days), tr.num(hours));
  if (hours) return tr("{0} ساعت و {1} دقیقه", tr.num(hours), tr.num(minutes));
  return tr("{0} دقیقه مانده", tr.num(Math.max(1, minutes)));
}

/**
 * The club's match under the header, with the one thing a fan can do now: before it the time left
 * and the prediction, during it the live score, after it the result and the players' ratings.
 */
export function MatchBar() {
  const tr = useTr();
  const s = getSettings();
  const league = getLeague();
  const f = barMatch(league);
  if (!f) return null;
  openDuePolls();
  const poll = currentPoll();
  const live = f.status === "live";
  const over = f.status === "finished";
  const contest = contestWeek(league.fixtures);
  const canPredict = isOpen(f) && !!f.round && f.round === contest;
  const round = f.round ? tr("هفتهٔ {0} لیگ برتر", tr.num(f.round)) : tr("لیگ برتر");
  const action = live
    ? { href: "/league/#schedule", text: tr("دنبال کردن بازی") }
    : over && poll && isOpenPoll(poll)
      ? { href: "/ratings/", text: tr("نمره به بازیکنان") }
      : canPredict
        ? { href: "/predict/", text: tr("پیش‌بینی کن") }
        : { href: "/league/", text: tr("جدول و نتایج") };
  const left = !live && !over ? countdown(tr, f.date) : undefined;
  const label = live ? tr("بازی زنده") : over ? tr("آخرین بازی") : tr("دیدار بعدی");
  return (
    <section className={`mbar bleed ${live ? "is-live" : ""}`} aria-label={label}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {!s.homeBanner?.hidden && <img className="mbar-bg" src={bannerUrl(s)} srcSet={bannerSrcSet(s)} sizes="100vw" alt="" width={2000} height={667} />}
      <div className="container mbar-in">
        <div className="mbar-match">
          <div className="mbar-team">
            <Crest team={f.home} size={64} />
            <span>{tr.x(f.home)}</span>
          </div>
          <div className="mbar-mid">
            {live || over ? <strong dir="ltr">{tr.score(f.homeScore ?? 0, f.awayScore ?? 0)}</strong> : <strong>{left ?? tr.time(f.date)}</strong>}
            {live ? (
              <span className="mbar-live"><span className="live-dot" aria-hidden="true" /> {f.minute ? tr("دقیقه {0}", tr.num(f.minute)) : f.liveLabel ? tr.x(f.liveLabel) : tr("در جریان")}</span>
            ) : (
              <span>{over ? tr("پایان بازی") : round}</span>
            )}
          </div>
          <div className="mbar-team is-away">
            <Crest team={f.away} size={64} />
            <span>{tr.x(f.away)}</span>
          </div>
        </div>
        <div className="mbar-foot">
          <span>{live || over ? round : tr("{0}، ساعت {1}", tr.weekday(f.date), tr.time(f.date))}</span>
          {!live && !over && s.ticketsUrl && <a className="btn btn-line" href={s.ticketsUrl} target="_blank" rel="noopener">{tr("خرید بلیت")}</a>}
          <Link className="btn btn-gold" href={action.href}>{action.text}</Link>
        </div>
      </div>
    </section>
  );
}

/** The other matches being played right now, on one line that scrolls sideways. */
export function LiveStrip() {
  const tr = useTr();
  const league = getLeague();
  const shown = barMatch(league);
  const live = league.fixtures.filter((f) => f.status === "live" && !(isClub(f) && f === shown));
  if (!live.length) return null;
  return (
    <section className="lstrip bleed" aria-labelledby="lstrip-title">
      <div className="container">
        <h2 id="lstrip-title"><span className="live-dot" aria-hidden="true" /> {tr("نتایج زنده")}</h2>
        <ul tabIndex={0} aria-labelledby="lstrip-title">
          {live.map((f) => (
            <li key={f.home + f.away}>
              <Link href="/league/#schedule">
                <Crest team={f.home} size={24} /> {tr.x(f.home)} <b dir="ltr">{tr.score(f.homeScore ?? 0, f.awayScore ?? 0)}</b> {tr.x(f.away)} <Crest team={f.away} size={24} />
                <span className="lstrip-min">{f.minute ? tr("دقیقه {0}", tr.num(f.minute)) : f.liveLabel ? tr.x(f.liveLabel) : tr("در جریان")}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/* ---------- News ---------- */

/** «۲۰ دقیقه پیش» for today's stories, the date for older ones. */
function ago(tr: Tr, date: string) {
  const min = Math.floor((Date.now() - Date.parse(date)) / 60_000);
  if (min >= 0 && min < 60) return tr("{0} دقیقه پیش", tr.num(Math.max(1, min)));
  if (min >= 60 && min < 24 * 60) return tr("{0} ساعت پیش", tr.num(Math.floor(min / 60)));
  return tr.shortDate(date);
}

function Kicker({ post, reading = false }: { post: Post; reading?: boolean }) {
  const tr = useTr();
  return (
    <span className="nk">
      <b>{tr.x(categoryName(post.categories[0] ?? "")) || tr("خبر")}</b>
      <span aria-hidden="true"> · </span>
      {reading ? tr("{0} دقیقه مطالعه", tr.num(readingMinutes(post.content))) : <time dateTime={post.date}>{ago(tr, post.date)}</time>}
    </span>
  );
}

const titleDir = (t: string) => (/[\u0600-\u06ff]/.test(t) ? "rtl" : "ltr");

/** A top story, large (a slide). */
export function Lead({ post, first = false }: { post: Post; first?: boolean }) {
  return (
    <Link href={post.path} className="lead-story">
      <Thumb post={post} eager={first} sizes="(max-width: 960px) 100vw, 800px" />
      <span className="lead-cap">
        <Kicker post={post} />
        <h2 dir={titleDir(post.title)}>{post.title}</h2>
        {post.excerpt && <span className="lead-text">{post.excerpt}</span>}
      </span>
    </Link>
  );
}

export function NewsRow({ post }: { post: Post }) {
  return (
    <li>
      <Link href={post.path} className="nrow">
        <Thumb post={post} sizes="150px" />
        <span>
          <Kicker post={post} />
          <h3>{post.title}</h3>
        </span>
      </Link>
    </li>
  );
}

/** Analysis and press conferences: words first, a small round photo. */
export function ReadRow({ post }: { post: Post }) {
  return (
    <li>
      <Link href={post.path} className="rrow">
        <span>
          <Kicker post={post} reading />
          <h3>{post.title}</h3>
        </span>
        <Thumb post={post} sizes="64px" />
      </Link>
    </li>
  );
}

export function VideoTile({ post }: { post: Post }) {
  return (
    <Link href={post.path} className="vtile">
      <Thumb post={post} sizes="(max-width: 720px) 250px, 300px" />
      <h3>{post.title}</h3>
    </Link>
  );
}

/** A fan's report: a tall photo with its title and the sender's name on it. */
export function FanTile({ post }: { post: Post }) {
  const tr = useTr();
  return (
    <Link href={post.path} className="ftile">
      <Thumb post={{ ...post, categories: post.categories.filter((c) => c !== VIDEO_CATEGORY) }} sizes="220px" />
      {post.categories.includes(VIDEO_CATEGORY) && <PlayIcon />}
      <span className="ftile-cap">
        <strong>{post.title}</strong>
        {post.author && <span>{tr.fan(post.author)}</span>}
      </span>
    </Link>
  );
}

/* ---------- The table around the club ---------- */

export function ShortTable() {
  const tr = useTr();
  const { rows, offset } = tableAroundClub(getLeague().standings);
  if (!rows.length) return null;
  // U+200E keeps the minus on the left of the number in the right-to-left pages too.
  const diff = (n: number) => `\u200e${n > 0 ? "+" : n < 0 ? "−" : ""}${tr.num(Math.abs(n))}`;
  return (
    <table className="stable">
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">{tr("تیم")}</th>
          <th scope="col">{tr("بازی")}</th>
          <th scope="col">{tr("تفاضل")}</th>
          <th scope="col">{tr("امتیاز")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.team} className={r.team === HOME_TEAM ? "is-club" : ""}>
            <td>{tr.num(offset + i + 1)}</td>
            <th scope="row">
              <Crest team={r.team} size={26} />
              <span>{tr.x(r.team)}</span>
            </th>
            <td>{tr.num(r.played)}</td>
            <td>{r.partial ? "—" : diff(r.goalsFor - r.goalsAgainst)}</td>
            <td>{tr.num(r.points)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Open matches of this week's contest (for the fan club). */
export function openPredictions() {
  const fixtures = getLeague().fixtures;
  const week = contestWeek(fixtures);
  if (!week) return undefined;
  const list = weekFixtures(week, fixtures).filter((f) => isOpen(f));
  return { week, open: list.length, club: list.find(isClub) };
}
