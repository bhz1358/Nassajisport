import { getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { AdSlot } from "../../ad-slot";
import Link from "@/lib/i18n/client";
import { notFound } from "next/navigation";
import { SampleNotice, SectionHeader, StoryCard } from "../../components";
import { PlayerWall } from "../../messages/wall";
import { PlayerCard, PlayerPhoto } from "../../squad-ui";
import { ageOn, getPlayer, getSquad, newsAboutPlayer, positionLabel } from "@/lib/squad";
import { absUrl, ldJson, shareMeta, siteOrigin } from "@/lib/seo-site";
import { HOME_TEAM } from "@/lib/site";

type Props = { params: Promise<{ slug: string }> };


export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const player = getPlayer((await params).slug);
  if (!player) return {};
  const name = tr.x(player.name);
  const bio = tr.x(player.bio);
  const title = tr("{0}، {1} نساجی مازندران", name, tr(positionLabel(player.position)));
  const description =
    (bio.length >= 60 ? bio.slice(0, 160) : "") ||
    tr("{0}، {1} شمارهٔ {2} تیم فوتبال نساجی مازندران: آمار بازی‌ها، گل‌ها و اخبار.", name, tr(positionLabel(player.position)), tr.num(player.number));
  return {
    title,
    description,
    alternates: tr.alt(`/team/${player.slug}/`),
    ...shareMeta({ tr, type: "profile", title, description, url: `/team/${player.slug}/`, image: player.photo, alt: name }),
  };
}

export default async function PlayerPage({ params }: Props) {
  const tr = await getTr();
  const player = getPlayer((await params).slug);
  if (!player) notFound();
  const squad = getSquad();
  const s = player.stats;
  const teammates = squad.players.filter((p) => p.position === player.position && p.slug !== player.slug).slice(0, 4);
  const news = tr.posts(newsAboutPlayer(player)).slice(0, 3);

  const stats: [string, number][] = [
    [tr("بازی"), s.appearances],
    [tr("دقیقه"), s.minutes],
    player.position === "GK" ? [tr("کلین‌شیت"), s.cleanSheets ?? 0] : [tr("گل"), s.goals],
    [tr("پاس گل"), s.assists],
    [tr("کارت زرد"), s.yellowCards],
    [tr("کارت قرمز"), s.redCards],
  ];

  const origin = await siteOrigin();
  const person = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: tr.x(player.name),
    url: `${origin}${tr.href(`/team/${player.slug}/`)}`,
    ...(player.photo ? { image: absUrl(origin, player.photo) } : {}),
    jobTitle: tr("بازیکن فوتبال ({0})", tr(positionLabel(player.position))),
    ...(player.birthDate ? { birthDate: player.birthDate } : {}),
    ...(player.nationality ? { nationality: player.nationality } : {}),
    ...(player.heightCm ? { height: { "@type": "QuantitativeValue", value: player.heightCm, unitCode: "CMT" } } : {}),
    memberOf: { "@type": "SportsTeam", name: tr.x(HOME_TEAM), sport: "Soccer", url: `${origin}/team/` },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(person) }} />
      <AdSlot slot={1} className="pbox-top" />
      {squad.isSample && <SampleNotice>{tr("اطلاعات این بازیکن نمونه است.")}</SampleNotice>}
      <nav className="breadcrumb" aria-label={tr("مسیر")}>
        <Link href="/team/">{tr("تیم")}</Link>
        <span aria-hidden="true">{tr.dir === "ltr" ? "›" : "‹"}</span>
        <span>{tr.x(player.name)}</span>
      </nav>

      <section className="player-hero">
        <PlayerPhoto player={player} className="player-hero-photo" />
        <div className="player-hero-info">
          <span className="player-hero-number">{tr.num(player.number)}</span>
          <h1>{tr.x(player.name)}</h1>
          <p>{tr.rich("{0} · نساجی مازندران", tr(positionLabel(player.position)))}</p>
        </div>
      </section>

      <div className="player-layout">
        <div>
          <section className="panel">
            <SectionHeader title={tr("آمار فصل {0}", tr.digits(squad.season))} />
            <dl className="stat-grid">
              {stats.map(([label, value]) => (
                <div key={label}>
                  <dd>{tr.num(value)}</dd>
                  <dt>{label}</dt>
                </div>
              ))}
            </dl>
          </section>
          {player.bio && (
            <section className="panel block-tight">
              <SectionHeader title={tr("درباره بازیکن")} />
              <p className="bio">{tr.x(player.bio)}</p>
            </section>
          )}
          {news.length > 0 && (
            <section className="block">
              <SectionHeader title={tr("اخبار مرتبط")} />
              <div className="rail rail-3">
                {news.map((p) => (
                  <StoryCard key={p.id} post={p} />
                ))}
              </div>
            </section>
          )}
        </div>

        <aside className="panel">
          <SectionHeader title={tr("مشخصات")} />
          <dl className="facts">
            <div>
              <dt>{tr("شماره")}</dt>
              <dd>{tr.num(player.number)}</dd>
            </div>
            <div>
              <dt>{tr("پست")}</dt>
              <dd>{tr(positionLabel(player.position))}</dd>
            </div>
            {player.birthDate && (
              <div>
                <dt>{tr("سن")}</dt>
                <dd>{tr.rich("{0} سال {1}", tr.num(ageOn(player.birthDate)), <span className="muted">({tr.date(player.birthDate)})</span>)}</dd>
              </div>
            )}
            {player.heightCm && (
              <div>
                <dt>{tr("قد")}</dt>
                <dd>{tr.rich("{0} سانتی‌متر", tr.num(player.heightCm))}</dd>
              </div>
            )}
            {player.foot && (
              <div>
                <dt>{tr("پای تخصصی")}</dt>
                <dd>{tr.x(player.foot)}</dd>
              </div>
            )}
            {player.nationality && (
              <div>
                <dt>{tr("ملیت")}</dt>
                <dd>{tr.x(player.nationality)}</dd>
              </div>
            )}
          </dl>
        </aside>
      </div>

      <PlayerWall slug={player.slug} name={tr.x(player.name)} />

      {teammates.length > 0 && (
        <section className="block">
          <SectionHeader title={tr("دیگر {0}‌ها", tr(positionLabel(player.position)))} href="/team/#players" />
          <div className="player-grid">
            {teammates.map((p) => (
              <PlayerCard key={p.slug} player={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}
