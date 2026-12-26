import { type Tr, getTr, useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { type Shown, wall, wallMatch } from "@/lib/fan-wall";
import type { WallMessage } from "@/lib/fan-wall-rules";
import { getFans } from "@/lib/fans";
import { getSettings, smallLogoUrl } from "@/lib/settings";
import { HOME_TEAM } from "@/lib/site";
import { getSquad } from "@/lib/squad";
import { FanAvatar } from "../predict/ui";
import { LikeButton, Rotator } from "./client";
import { visitorIds } from "./visitor";

const PAGE = "/messages/";

export const rivalOf = (m: { home: string; away: string }) => (m.home === HOME_TEAM ? m.away : m.home);
export const matchTitle = (tr: Tr, m: { home: string; away: string }) => tr("بازی با {0}", tr.x(rivalOf(m)));

/** Who it is written to, with their picture. */
function To({ m }: { m: WallMessage }) {
  const tr = useTr();
  const squad = getSquad();
  const player = squad.players.find((p) => p.slug === m.to);
  const coach = squad.staff.find((s) => /^سرمربی/.test(s.role));
  const photo = m.to === "team" ? smallLogoUrl(getSettings()) : m.to === "coach" ? coach?.photo : player?.photo;
  const label = m.to === "team" ? tr("به تیم نساجی") : m.to === "coach" ? tr("به سرمربی") : tr("به {0}", tr.x(player?.name ?? m.toName ?? ""));
  const inner = (
    <>
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} alt="" width={30} height={30} loading="lazy" className={m.to === "team" ? "is-logo" : ""} />
      ) : (
        <i aria-hidden="true">{player ? tr.num(player.number) : "★"}</i>
      )}
      {label}
    </>
  );
  return player ? <Link href={`/team/${player.slug}/`} className="fw-chip">{inner}</Link> : <span className="fw-chip">{inner}</span>;
}

/** A woven label: the message, who wrote it, and the heart. */
export function MessageCard({ m }: { m: Shown }) {
  const tr = useTr();
  const tone = m.star ? "gold" : ["red", "navy", "ink"][parseInt(m.id.slice(0, 6), 16) % 3];
  const fan = getFans().find((f) => f.id === m.fanId);
  return (
    <article className={`fw-card is-${tone}`} id={`m-${m.id}`}>
      <header>
        <To m={m} />
        {m.star && <span className="fw-star">{tr("★ برگزیده")}</span>}
      </header>
      {/* Written by fans in Persian, whatever the page's language. */}
      <p className="fw-text" dir="auto">{m.text}</p>
      <footer>
        <FanAvatar name={m.name} src={fan && !fan.blocked ? fan.avatar : undefined} size={36} />
        <span className="fw-by">
          <b><bdi>{m.name}</bdi></b>
          <small>{m.city && <><bdi>{m.city}</bdi> · </>}<bdi>{tr.date(m.at)}</bdi></small>
        </span>
        <LikeButton id={m.id} likes={m.likes} liked={m.liked} />
      </footer>
    </article>
  );
}

const HOME_COUNT = 6;

/** The home page's strip: the chosen messages first, then the newest; an invitation when there are none. */
export async function HomeWall() {
  const tr = await getTr();
  const all = wall(await visitorIds());
  const now = all.filter((m) => m.current);
  const list = (now.length ? now : all.filter((m) => m.star)).toSorted((a, b) => Number(!!b.star) - Number(!!a.star)).slice(0, HOME_COUNT);
  const match = wallMatch();
  return (
    <section className="fw fw-home block" aria-labelledby="fw-home-title">
      <div className="fw-home-intro">
        <h2 id="fw-home-title">{tr("پیام به تیم")}</h2>
        <p>{match ? tr("برای {0} چه حرفی با بچه‌ها دارید؟", matchTitle(tr, match)) : tr("چه حرفی با بچه‌ها دارید؟")}</p>
        <div className="fw-home-links">
          <Link href={PAGE} className="btn btn-primary">{tr("پیام بنویسید")}</Link>
          {all.length > 0 && <Link href={`${PAGE}#wall`} className="fw-more">{tr("همهٔ پیام‌ها")}</Link>}
        </div>
      </div>
      {list.length > 0 ? (
        <Rotator>{list.map((m) => <MessageCard key={m.id} m={m} />)}</Rotator>
      ) : (
        <div className="fw-card is-red fw-first">
          <p className="fw-text">{tr("اولین پیام این دیوار را شما بنویسید.")}</p>
        </div>
      )}
    </section>
  );
}

/** A player's page: the last three messages for him. */
export async function PlayerWall({ slug, name }: { slug: string; name: string }) {
  const tr = await getTr();
  const list = wall(await visitorIds()).filter((m) => m.to === slug).slice(0, 3);
  return (
    <section className="fw fw-player block" aria-labelledby="fw-player-title">
      <div className="fw-player-head">
        <h2 id="fw-player-title">{tr("پیام هواداران به {0}", name)}</h2>
        <Link href={`${PAGE}?to=${encodeURIComponent(slug)}`} className="btn btn-primary">{tr("پیام بنویسید")}</Link>
      </div>
      {list.length > 0 && <div className="fw-grid">{list.map((m) => <MessageCard key={m.id} m={m} />)}</div>}
    </section>
  );
}
