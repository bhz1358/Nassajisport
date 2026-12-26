import type { Metadata } from "next";
import { getTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { getWallMessages, sentToday, wall, wallMatch } from "@/lib/fan-wall";
import { MAX_MESSAGE } from "@/lib/fan-wall-rules";
import { currentFan, isRegistered } from "@/lib/fans";
import { shareMeta } from "@/lib/seo-site";
import { getSquad, POSITIONS } from "@/lib/squad";
import { Composer } from "./client";
import { visitorIds } from "./visitor";
import { matchTitle, MessageCard } from "./wall";

const PAGE = "/messages/";
const STEP = 20;

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("پیام هواداران به تیم نساجی");
  const description = tr("پیام کوتاه خود را برای تیم، سرمربی یا بازیکن محبوبتان در نساجی مازندران بنویسید و پیام هواداران دیگر را بخوانید و بپسندید.");
  return { title, description, alternates: tr.alt(PAGE), ...shareMeta({ tr, title, description, url: PAGE }) };
}

export default async function MessagesPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const tr = await getTr();
  const sp = await searchParams;
  const fan = await currentFan();
  const squad = getSquad();
  const all = wall(await visitorIds());
  const next = wallMatch();

  // Past matches keep their messages, each under its own title.
  const past = new Map<string, { match: NonNullable<(typeof all)[number]["match"]>; count: number }>();
  for (const m of all) if (!m.current && m.match) past.set(m.match.key, { match: m.match, count: (past.get(m.match.key)?.count ?? 0) + 1 });
  const shownMatch = sp.match ? past.get(sp.match)?.match : undefined;

  const base = all.filter((m) => (shownMatch ? !m.current && m.match?.key === shownMatch.key : m.current));
  const to = typeof sp.to === "string" ? sp.to : "";
  const top = sp.sort === "top";
  // One player's messages: also those of earlier matches.
  const isPlayer = squad.players.some((p) => p.slug === to);
  const list = (isPlayer && !shownMatch ? all : base).filter((m) => !to || m.to === to);
  if (top) list.sort((a, b) => b.likes - a.likes || b.at.localeCompare(a.at));
  const n = Math.max(1, Math.min(200, Number(sp.n) || 1));
  const url = (o: Record<string, string | undefined>) => {
    const q = new URLSearchParams(Object.entries({ match: shownMatch?.key, to, sort: top ? "top" : "", ...o }).filter((e): e is [string, string] => !!e[1]));
    return `${PAGE}${q.size ? `?${q}` : ""}#wall`;
  };

  const written = new Set(base.map((m) => m.to));
  const chips = [
    { value: "", label: tr("همه") },
    { value: "team", label: tr("تیم") },
    { value: "coach", label: tr("سرمربی") },
    ...squad.players.filter((p) => written.has(p.slug) || p.slug === to).map((p) => ({ value: p.slug, label: tr.x(p.name) })),
  ];
  const groups = [
    { label: tr("تیم"), options: [{ value: "team", label: tr("همهٔ تیم نساجی") }, { value: "coach", label: tr("سرمربی") }] },
    ...POSITIONS.map((g) => ({ label: tr(g.plural), options: squad.players.filter((p) => p.position === g.key).map((p) => ({ value: p.slug, label: tr.x(p.name) })) })).filter((g) => g.options.length),
  ];
  const today = fan ? sentToday(fan.id) : undefined;
  const city = fan ? getWallMessages().find((m) => m.fanId === fan.id && m.city)?.city : undefined;
  const likes = all.reduce((s, m) => s + m.likes, 0);

  return (
    <div className="fw fw-page">
      <section className="fw-hero">
        <div className="fw-hero-text">
          {next && <span className="fw-kicker">{matchTitle(tr, next)} · {tr.date(next.date)}</span>}
          <h1>{tr("پیام به تیم")}</h1>
          <p>{tr("در {0} حرف بنویسید چه می‌خواهید به بچه‌های نساجی بگویید.", tr.num(MAX_MESSAGE))}</p>
          {all.length > 0 && (
            <dl className="fw-stats">
              <div><dd>{tr.num(all.length)}</dd><dt>{tr("پیام")}</dt></div>
              <div><dd>{tr.num(likes)}</dd><dt>{tr("پسند")}</dt></div>
            </dl>
          )}
        </div>
        {!fan ? (
          <div className="fw-composer fw-gate">
            <p>{tr("برای نوشتن پیام با حساب هواداری وارد شوید. ثبت‌نام رایگان است؛ برای پسندیدن پیام‌ها ورود لازم نیست.")}</p>
            <Link className="btn btn-primary" href="/predict/login/?next=/messages/">{tr("ورود / ثبت‌نام رایگان")}</Link>
          </div>
        ) : !isRegistered(fan) ? (
          <div className="fw-composer fw-gate">
            <p>{tr("اول ثبت‌نام خود را کامل کنید (نام و نام خانوادگی).")}</p>
            <Link className="btn btn-primary" href="/predict/me/?next=/messages/">{tr("تکمیل ثبت‌نام")}</Link>
          </div>
        ) : today ? (
          <div className="fw-composer fw-gate">
            <p className="fw-text" dir="auto">{today.text}</p>
            <p>{today.status === "published" ? tr("پیام امروزتان روی دیوار است؛ فردا دوباره بنویسید.") : tr("پیام امروزتان رسید و بعد از بررسی روی دیوار می‌رود؛ فردا دوباره بنویسید.")}</p>
          </div>
        ) : (
          <Composer name={fan.name} city={city} to={isPlayer || to === "coach" ? to : "team"} groups={groups} />
        )}
      </section>

      <section id="wall" className="fw-wall" aria-labelledby="wall-title">
        <div className="fw-bar">
          <h2 id="wall-title">{shownMatch ? tr("پیام‌های {0}", matchTitle(tr, shownMatch)) : tr("دیوار هواداران")}</h2>
          <nav className="fw-sort" aria-label={tr("ترتیب پیام‌ها")}>
            <Link href={url({ sort: undefined })} scroll={false} aria-current={!top ? "true" : undefined}>{tr("تازه‌ترین")}</Link>
            <Link href={url({ sort: "top" })} scroll={false} aria-current={top ? "true" : undefined}>{tr("محبوب‌ترین")}</Link>
          </nav>
        </div>
        <nav className="fw-chips" aria-label={tr("گیرندهٔ پیام")}>
          {shownMatch && <Link href={`${PAGE}#wall`} scroll={false}>{tr("برگشت به دیوار امروز")}</Link>}
          {chips.map((c) => (
            <Link key={c.value} href={url({ to: c.value })} scroll={false} aria-current={c.value === to ? "true" : undefined}>{c.label}</Link>
          ))}
        </nav>
        {list.length ? (
          <div className="fw-grid">{list.slice(0, n * STEP).map((m) => <MessageCard key={m.id} m={m} />)}</div>
        ) : (
          <p className="fw-empty">{to ? tr("هنوز پیامی برای این گیرنده نیست؛ اولین نفر باشید.") : tr("اولین پیام این دیوار را شما بنویسید.")}</p>
        )}
        {list.length > n * STEP && (
          <p className="fw-next"><Link href={url({ n: String(n + 1) }).replace("#wall", "")} scroll={false} className="btn btn-primary">{tr("پیام‌های بیشتر")}</Link></p>
        )}
      </section>

      {past.size > 0 && (
        <section className="fw-past" aria-labelledby="past-title">
          <h2 id="past-title">{tr("پیام‌های بازی‌های قبل")}</h2>
          <div className="fw-chips">
            {[...past.values()].sort((a, b) => b.match.date.localeCompare(a.match.date)).map(({ match, count }) => (
              <Link key={match.key} href={`${PAGE}?match=${encodeURIComponent(match.key)}#wall`} aria-current={match.key === shownMatch?.key ? "true" : undefined}>
                {matchTitle(tr, match)} <small>{tr.num(count)}</small>
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
