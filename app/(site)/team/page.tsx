import { photoSet } from "@/lib/photo-sizes";
import { useTr, getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import { AdSlot } from "../ad-slot";
import { SampleNotice, SectionHeader } from "../components";
import { BenchList, MatchPitch, PlayerCard } from "../squad-ui";
import { getSquad, POSITIONS } from "@/lib/squad";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("بازیکنان و کادر فنی نساجی مازندران");
  const description = tr("فهرست بازیکنان تیم فوتبال نساجی مازندران با شماره و پست، ترکیب بازی و کادر فنی؛ آمار و اخبار هر بازیکن.");
  return { title, description, alternates: tr.alt("/team/"), ...shareMeta({ tr, title, description, url: "/team/" }) };
}

export default function TeamPage() {
  const tr = useTr();
  const squad = getSquad();
  const lu = squad.lineup;

  return (
    <>
      <AdSlot slot={1} className="pbox-top" />
      {squad.isSample && (
        <SampleNotice>{tr("بازیکنان، آمار و ترکیب این صفحه نمونه است. اطلاعات واقعی تیم بعداً از پنل مدیریت وارد می‌شود.")}</SampleNotice>
      )}
      <header className="team-header">
        <div>
          <h1 className="page-title">{tr("نساجی مازندران")}</h1>
          <p className="muted">{tr.rich("فصل {0} · {1} بازیکن", tr.digits(squad.season), tr.num(squad.players.length))}</p>
        </div>
        <nav className="team-tabs" aria-label={tr("بخش‌های تیم")}>
          {squad.lineup && <a href="#lineup">{tr("ترکیب")}</a>}
          <a href="#players">{tr("بازیکنان")}</a>
          <a href="#staff">{tr("کادر فنی")}</a>
        </nav>
      </header>

      {lu && (
        <section id="lineup" className="block lineup">
          <SectionHeader title={tr("ترکیب آخرین بازی")} />
          <p className="lineup-meta">
            <strong>{tr.x(lu.match)}</strong>
            <span>
              {tr.date(lu.date)}
              {lu.competition && ` · ${tr.x(lu.competition)}`}
              {lu.venue && ` · ${tr.x(lu.venue)}`}
            </span>
          </p>
          <div className="lineup-grid">
            <MatchPitch lineup={lu} />
            <div className="lineup-teams">
              {[
                { t: lu.home, away: false },
                { t: lu.away, away: true },
              ].map(({ t, away }) => (
                <div key={t.team} className="panel lineup-team">
                  <h3>
                    {tr.x(t.team)} <span dir="ltr">{t.formation}</span>
                  </h3>
                  {t.coach && (
                    <p className="muted">{tr.rich("سرمربی: {0}", <strong>{tr.x(t.coach)}</strong>)}</p>
                  )}
                  <h4>{tr("ذخیره‌ها")}</h4>
                  <BenchList players={t.substitutes} away={away} />
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      <section id="players" className="block">
        {POSITIONS.map((pos) => {
          const players = squad.players.filter((p) => p.position === pos.key).sort((a, b) => a.number - b.number);
          if (players.length === 0) return null;
          return (
            <div key={pos.key} className="position-group">
              <SectionHeader title={`${tr(pos.plural)} (${tr.num(players.length)})`} />
              <div className="player-grid">
                {players.map((p) => (
                  <PlayerCard key={p.slug} player={p} />
                ))}
              </div>
            </div>
          );
        })}
      </section>

      <section id="staff" className="block">
        <SectionHeader title={tr("کادر فنی")} />
        <ul className="staff-grid">
          {squad.staff.map((s) => (
            <li key={s.name} className="panel">
              {s.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img {...photoSet(s.photo, "64px")} alt={tr.x(s.name)} width={64} height={64} className="avatar staff-photo" loading="lazy" />
              ) : (
                <span className="avatar" aria-hidden="true">
                  {tr.x(s.name).charAt(0)}
                </span>
              )}
              <div>
                <strong>{tr.x(s.name)}</strong>
                <span className="muted">{tr.x(s.role)}</span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
