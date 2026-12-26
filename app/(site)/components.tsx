import { useTr, type Tr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { categoryName } from "@/lib/content";
import { readingMinutes } from "@/lib/format";
import { postImage } from "@/lib/images";
import { getLeague, teamLogo } from "@/lib/league";
import { photoSet } from "@/lib/photo-sizes";
import { getSettings, smallLogoUrl } from "@/lib/settings";
import { HOME_TEAM, VIDEO_CATEGORY } from "@/lib/site";
import { splitTitle } from "@/lib/title";
import type { Fixture, Post, StandingRow } from "@/lib/types";

const isVideo = (p: Post) => p.categories.includes(VIDEO_CATEGORY);

export function HighlightTitle({ title }: { title: string }) {
  const [gold, rest] = splitTitle(title);
  return (
    <>
      {gold && <span className="gold-text">{gold}</span>}
      {rest}
    </>
  );
}

/** How wide a card's photo is shown: the whole column on phones, about a third of the page on wide screens. */
const CARD = "(max-width: 720px) 92vw, 440px";

export function Thumb({ post, className = "", eager = false, sizes = CARD }: { post: Post; className?: string; eager?: boolean; sizes?: string }) {
  const src = postImage(post);
  return (
    <div className={`thumb ${className}`}>
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img {...photoSet(src, sizes)} alt="" loading={eager ? "eager" : "lazy"} fetchPriority={eager ? "high" : undefined} decoding="async" />
      ) : (
        <div className="thumb-empty" aria-hidden="true">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={smallLogoUrl(getSettings())} alt="" loading="lazy" decoding="async" />
        </div>
      )}
      {isVideo(post) && <PlayIcon />}
    </div>
  );
}

export function PlayIcon({ large = false }: { large?: boolean }) {
  const tr = useTr();
  return (
    <span className={`play ${large ? "play-lg" : ""}`} aria-label={tr("ویدیو")}>
      <svg viewBox="0 0 24 24" width={large ? 26 : 20} height={large ? 26 : 20} aria-hidden="true">
        <path d="M8 5v14l11-7z" fill="currentColor" />
      </svg>
    </span>
  );
}

export function CategoryBadge({ slug }: { slug?: string }) {
  const tr = useTr();
  if (!slug) return null;
  return <span className="badge">{tr.x(categoryName(slug))}</span>;
}

function Meta({ post, withReading = false }: { post: Post; withReading?: boolean }) {
  const tr = useTr();
  return (
    <p className="meta">
      <time dateTime={post.date}>{tr.shortDate(post.date)}</time>
      {withReading && <span>{tr.rich("{0} دقیقه مطالعه", tr.num(readingMinutes(post.content)))}</span>}
    </p>
  );
}

export function SectionHeader({ title, href, action }: { title: React.ReactNode; href?: string; action?: React.ReactNode; tone?: "dark" }) {
  const tr = useTr();
  return (
    <div className="section-header">
      <h2>{title}</h2>
      {action}
      {href && (
        <Link href={href} className="more">{tr.rich("مشاهده همه {0}", <span aria-hidden="true">{tr.next}</span>)}</Link>
      )}
    </div>
  );
}

/* ---------- Story cards ---------- */

/** Glass card from the design: gold tag, optional photo, title, meta. */
export function NewsCard({ post, withImage = false, featured = false }: { post: Post; withImage?: boolean; featured?: boolean }) {
  const tr = useTr();
  return (
    <Link href={post.path} className={`news-card ${featured ? "is-featured" : ""} ${withImage ? "has-image" : ""}`}>
      {withImage && <Thumb post={post} className="news-card-media" />}
      <div className="news-card-body">
        <span className="tag">{tr.x(categoryName(post.categories[0] ?? "")) || tr("خبر")}</span>
        <h3>{post.title}</h3>
        <Meta post={post} />
      </div>
    </Link>
  );
}

export function LeadStory({ post }: { post: Post }) {
  const tr = useTr();
  return (
    <Link href={post.path} className="lead">
      <Thumb post={post} className="lead-media" eager sizes="(max-width: 960px) 100vw, 820px" />
      <div className="lead-body">
        <span className="tag">{tr.x(categoryName(post.categories[0] ?? "")) || tr("خبر")}</span>
        <h2>
          <HighlightTitle title={post.title} />
        </h2>
        {post.excerpt && <p className="lead-excerpt">{post.excerpt}</p>}
        <Meta post={post} withReading />
      </div>
    </Link>
  );
}

export function StoryCard({ post }: { post: Post }) {
  const tr = useTr();
  return (
    <Link href={post.path} className="story">
      <Thumb post={post} className="story-media" />
      <div className="story-body">
        <span className="kicker">{tr.x(categoryName(post.categories[0] ?? ""))}</span>
        <h3>{post.title}</h3>
        <Meta post={post} />
      </div>
    </Link>
  );
}

export function StoryRow({ post }: { post: Post }) {
  const tr = useTr();
  return (
    <Link href={post.path} className="story-row">
      <Thumb post={post} className="story-row-media" sizes="150px" />
      <div>
        <span className="kicker">{tr.x(categoryName(post.categories[0] ?? ""))}</span>
        <h3>{post.title}</h3>
        <Meta post={post} />
      </div>
    </Link>
  );
}

export function VideoCard({ post }: { post: Post }) {
  return (
    <Link href={post.path} className="video-card">
      <Thumb post={post} className="video-media" />
      <h3>{post.title}</h3>
      <Meta post={post} />
    </Link>
  );
}

export function OpinionCard({ post }: { post: Post }) {
  const tr = useTr();
  const author = post.author ?? tr("تحریریه");
  return (
    <Link href={post.path} className="opinion">
      <span className="avatar" aria-hidden="true">
        {author.charAt(0)}
      </span>
      <div>
        <span className="kicker">{tr.x(categoryName(post.categories[0] ?? ""))}</span>
        <h3>{post.title}</h3>
        <p className="meta">
          <span>{tr.x(author)}</span>
          <span>{tr.rich("{0} دقیقه مطالعه", tr.num(readingMinutes(post.content)))}</span>
        </p>
      </div>
    </Link>
  );
}

export function QuoteCard({ post }: { post: Post }) {
  return (
    <Link href={post.path} className="quote-card">
      <span className="quote-mark" aria-hidden="true">
        ”
      </span>
      <h3>{post.title}</h3>
      <Meta post={post} />
    </Link>
  );
}

export function LatestTimeline({ posts }: { posts: Post[] }) {
  const tr = useTr();
  return (
    <ol className="timeline">
      {posts.map((p) => (
        <li key={p.id}>
          <time dateTime={p.date}>{tr.time(p.date)}</time>
          <Link href={p.path}>{p.title}</Link>
        </li>
      ))}
    </ol>
  );
}

/** Breaking-news bar: crimson to gold, headlines scroll slowly and pause on hover. */
export function BreakingBar({ posts }: { posts: Post[] }) {
  const tr = useTr();
  if (posts.length === 0) return null;
  const items = (copy: boolean) =>
    posts.map((p) => (
      <Link key={p.id} href={p.path} tabIndex={copy ? -1 : undefined}>
        {p.title}
      </Link>
    ));
  return (
    <div className="breaking" role="region" aria-label={tr("اخبار فوری")}>
      <div className="breaking-inner">
        <strong className="breaking-label">{tr.rich("{0} اخبار فوری", <span className="live-dot" />)}</strong>
        <div className="breaking-track">
          <div className="breaking-run">
            {items(false)}
            {/* Second copy makes the loop seamless; hidden from screen readers. */}
            <span aria-hidden="true" className="breaking-dup">
              {items(true)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------- Football ---------- */

const CREST_COLORS = ["#6d28d9", "#b91c1c", "#0f766e", "#1d4ed8", "#b45309", "#0369a1", "#be185d", "#4d7c0f"];

export function Crest({ team, size = 28 }: { team: string; size?: number }) {
  const logo = teamLogo(getLeague(), team);
  if (logo) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={logo} alt="" className="crest crest-img" width={size} height={size} style={{ width: size, height: size }} loading="lazy" />;
  }
  const color =
    team === HOME_TEAM ? "var(--brand-600)" : CREST_COLORS[[...team].reduce((a, c) => a + c.charCodeAt(0), 0) % CREST_COLORS.length];
  return (
    <span className="crest" style={{ width: size, height: size, background: color, fontSize: size * 0.42 }} aria-hidden="true">
      {team.charAt(0)}
    </span>
  );
}

function Score({ f }: { f: Fixture }) {
  const tr = useTr();
  if (f.status === "scheduled") return <span className="score is-time">{tr.time(f.date)}</span>;
  // Separate spans so in RTL the home score sits on the home team's side.
  return (
    <span className={`score ${f.status === "live" ? "is-live" : ""}`}>
      <span>{tr.num(f.homeScore ?? 0)}</span>
      <span className="sep">-</span>
      <span>{tr.num(f.awayScore ?? 0)}</span>
    </span>
  );
}

/** "دقیقه ۶۷", or the live feed's words when there is no minute ("بین دو نیمه"). */
const liveText = (tr: Tr, f: Fixture) => (f.minute ? tr("دقیقه {0}", tr.num(f.minute)) : f.liveLabel ? tr.x(f.liveLabel) : tr("در جریان"));

function StatusLabel({ f }: { f: Fixture }) {
  const tr = useTr();
  if (f.status === "live")
    return (
      <span className="status is-live">{tr.rich("{0} زنده · {1}", <span className="live-dot" />, liveText(tr, f))}</span>
    );
  if (f.status === "finished") return <span className="status">{tr("پایان بازی")}</span>;
  return <span className="status">{tr.shortDate(f.date)}</span>;
}

/** Sidebar card: the club's next match with matchweek, crests, day, time and venue. */
export function NextMatchCard({ f }: { f?: Fixture }) {
  const tr = useTr();
  if (!f) {
    return (
      <div className="next-match is-empty">
        <span className="next-match-label">{tr("دیدار بعدی")}</span>
        <p className="muted">{tr("برنامه‌ی بازی بعدی هنوز ثبت نشده.")}</p>
      </div>
    );
  }
  const live = f.status === "live";
  return (
    <Link href="/league/" className={`next-match ${live ? "is-live" : ""}`}>
      <div className="next-match-top">
        <span className="next-match-label">{live ? tr("در حال برگزاری") : tr("دیدار بعدی")}</span>
        {f.round ? <span className="next-match-round">{tr.rich("هفته {0}", tr.num(f.round))}</span> : null}
      </div>
      <div className="next-match-teams">
        <div className="nm-team">
          <Crest team={f.home} size={60} />
          <strong>{tr.x(f.home)}</strong>
        </div>
        <div className="nm-center">
          {live ? (
            <span className="nm-score" dir="ltr">
              {tr.score(f.homeScore ?? 0, f.awayScore ?? 0)}
            </span>
          ) : (
            <span className="nm-time">{tr.time(f.date)}</span>
          )}
          <span className="nm-date">{live ? liveText(tr, f) : tr.weekday(f.date)}</span>
        </div>
        <div className="nm-team">
          <Crest team={f.away} size={60} />
          <strong>{tr.x(f.away)}</strong>
        </div>
      </div>
      {f.venue && <div className="next-match-foot">{tr.x(f.venue)}</div>}
    </Link>
  );
}

/** Compact result rows for the sidebar. */
/**
 * «نتایج زنده» in the header: a blinking red dot and bold label, linking to the
 * results and table. Solid red and stronger while a league match is being played.
 */
export function LiveButton({ live }: { live: number }) {
  const tr = useTr();
  return (
    <Link href="/league/" className={`live-btn ${live ? "is-on" : ""}`} title={live ? tr("{0} بازی در جریان است", tr.num(live)) : tr("نتایج و جدول لیگ")}>
      <span className="live-dot" aria-hidden="true" />
      <span className="live-btn-text">{tr.rich("{0}زنده", <span className="live-btn-word">{tr("نتایج")}{" "}</span>)}</span>
      {live > 0 && <span className="live-btn-count">{tr.num(live)}</span>}
    </Link>
  );
}

/** The club's featured match: the first thing a fan looks for. */
export function MatchHero({ f, competition }: { f: Fixture; competition: string }) {
  const tr = useTr();
  const { ticketsUrl } = getSettings();
  return (
    <section className={`match-hero ${f.status === "live" ? "is-live" : ""}`} aria-label={tr("بازی نساجی")}>
      <div className="match-hero-top">
        <span>{f.status === "live" ? tr("در جریان") : f.status === "scheduled" ? tr("بازی بعدی") : tr("آخرین بازی")}</span>
        <span>{tr.x(competition)}</span>
      </div>
      <div className="match-hero-teams">
        <div className="mh-team">
          <Crest team={f.home} size={64} />
          <strong>{tr.x(f.home)}</strong>
        </div>
        <div className="mh-center">
          <Score f={f} />
          <StatusLabel f={f} />
        </div>
        <div className="mh-team">
          <Crest team={f.away} size={64} />
          <strong>{tr.x(f.away)}</strong>
        </div>
      </div>
      <div className="match-hero-foot">
        <span>
          {tr.weekday(f.date)}
          {f.venue && ` · ${tr.x(f.venue)}`}
        </span>
        <div className="mh-actions">
          <Link href="/league/" className="btn btn-ghost">{tr("مرکز لیگ")}</Link>
          {f.status === "scheduled" && ticketsUrl && (
            <a href={ticketsUrl} className="btn btn-primary" target="_blank" rel="noopener">{tr("خرید بلیت")}</a>
          )}
        </div>
      </div>
    </section>
  );
}

export function FixtureRow({ f }: { f: Fixture }) {
  const tr = useTr();
  const isClub = f.home === HOME_TEAM || f.away === HOME_TEAM;
  return (
    <li className={`fixture ${isClub ? "is-club" : ""}`}>
      <span className="fx-team fx-home">
        {tr.x(f.home)} <Crest team={f.home} size={22} />
      </span>
      <Score f={f} />
      <span className="fx-team fx-away">
        <Crest team={f.away} size={22} /> {tr.x(f.away)}
      </span>
      <StatusLabel f={f} />
    </li>
  );
}

const FORM_LABEL = { W: "ب", D: "م", L: "ش" } as const;

export function FormDots({ form }: { form?: StandingRow["form"] }) {
  const tr = useTr();
  if (!form?.length) return null;
  return (
    <span className="form">
      {form.map((r, i) => (
        <span key={i} className={`form-${r}`} title={r === "W" ? tr("برد") : r === "D" ? tr("مساوی") : tr("شکست")}>
          {tr(FORM_LABEL[r])}
        </span>
      ))}
    </span>
  );
}

/** A dash for columns the source table did not give (see StandingRow.partial). */
const known = (tr: Tr, r: StandingRow, n: number) => (r.partial ? "—" : tr.num(n));

/** The last four teams of the league go down this season (سقوط): a red arrow and tint. */
export const RELEGATED = 4;
const relegationClass = (index: number, total: number) =>
  total > RELEGATED * 2 && index >= total - RELEGATED ? ` is-relegation${index === total - RELEGATED ? " is-relegation-first" : ""}` : "";
function Pos({ n, down }: { n: number; down: boolean }) {
  const tr = useTr();
  return (
    <td className="pos">
      {down && (
        <span className="releg-arrow" title={tr("منطقهٔ سقوط")} aria-label={tr("منطقهٔ سقوط")}>
          ▼
        </span>
      )}
      {tr.num(n)}
    </td>
  );
}

/** Home page table: every team, only played / won / drawn / lost / points. */
export function HomeStandings({ rows }: { rows: StandingRow[] }) {
  const tr = useTr();
  return (
    <table className="standings is-home-table">
      <thead>
        <tr>
          <th>#</th>
          <th className="team-col">{tr("تیم")}</th>
          <th title={tr("بازی")}>{tr("بازی")}</th>
          <th title={tr("برد")}>{tr("ب")}</th>
          <th title={tr("مساوی")}>{tr("م")}</th>
          <th title={tr("باخت (شکست)")}>{tr("ش")}</th>
          <th title={tr("امتیاز")} className="pts-col">{tr("امتیاز")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.team} className={`${r.team === HOME_TEAM ? "is-club" : ""}${relegationClass(i, rows.length)}`}>
            <Pos n={i + 1} down={!!relegationClass(i, rows.length)} />
            <td className="team-col">
              <Crest team={r.team} size={18} />
              <span className="team-name">{tr.x(r.team)}</span>
            </td>
            <td>{tr.num(r.played)}</td>
            <td>{known(tr, r, r.won)}</td>
            <td>{known(tr, r, r.drawn)}</td>
            <td>{known(tr, r, r.lost)}</td>
            <td className="pts">
              {tr.num(r.points)}
              {r.deducted ? (
                <sup className="deducted" title={tr("{0} امتیاز کسر شده", tr.num(r.deducted))}>
                  −{tr.num(r.deducted)}
                </sup>
              ) : null}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function StandingsTable({ rows, offset = 0, compact = false }: { rows: StandingRow[]; offset?: number; compact?: boolean }) {
  const tr = useTr();
  return (
    <table className={`standings ${compact ? "is-compact" : ""}`}>
      <thead>
        <tr>
          <th>#</th>
          <th className="team-col">{tr("تیم")}</th>
          <th>{tr("بازی")}</th>
          {!compact && (
            <>
              <th className="col-detail">{tr("برد")}</th>
              <th className="col-detail">{tr("مساوی")}</th>
              <th className="col-detail">{tr("باخت")}</th>
              <th className="col-detail">{tr("زده")}</th>
              <th className="col-detail">{tr("خورده")}</th>
            </>
          )}
          <th>{tr("تفاضل")}</th>
          <th>{tr("امتیاز")}</th>
          {!compact && <th className="form-col">{tr("۵ بازی اخیر")}</th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => (
          <tr key={r.team} className={`${r.team === HOME_TEAM ? "is-club" : ""}${relegationClass(offset + i, offset + rows.length)}`}>
            <Pos n={offset + i + 1} down={!!relegationClass(offset + i, offset + rows.length)} />
            <td className="team-col">
              <Crest team={r.team} size={20} />
              {tr.x(r.team)}
            </td>
            <td>{tr.num(r.played)}</td>
            {!compact && (
              <>
                <td className="col-detail">{known(tr, r, r.won)}</td>
                <td className="col-detail">{known(tr, r, r.drawn)}</td>
                <td className="col-detail">{known(tr, r, r.lost)}</td>
                <td className="col-detail">{known(tr, r, r.goalsFor)}</td>
                <td className="col-detail">{known(tr, r, r.goalsAgainst)}</td>
              </>
            )}
            <td dir="ltr">{known(tr, r, r.goalsFor - r.goalsAgainst)}</td>
            <td className="pts">
              {tr.num(r.points)}
              {r.deducted ? (
                <sup className="deducted" title={tr("{0} امتیاز کسر شده", tr.num(r.deducted))}>
                  −{tr.num(r.deducted)}
                </sup>
              ) : null}
            </td>
            {!compact && (
              <td className="form-col">
                <FormDots form={r.form} />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SampleNotice({ children }: { children: React.ReactNode }) {
  return <div className="sample-notice">{children}</div>;
}
