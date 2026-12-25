import { useTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { currentPoll, isOpenPoll, latestClosedPoll, openDuePolls, photoOf, pollBest, pollVotes } from "@/lib/ratings";
import { PlayerPhoto } from "./PlayerPhoto";

/**
 * Home page: «بازیکن برتر هفته به انتخاب هواداران». While a poll is open and has votes, its
 * leader so far (marked as such) with an invitation to rate; otherwise the last closed poll's best.
 */
export function BestPlayerBox() {
  const tr = useTr();
  openDuePolls();
  const open = currentPoll();
  const isOpen = open && isOpenPoll(open);
  const live = isOpen ? pollBest(open!) : undefined;
  const done = live ? open : latestClosedPoll();
  const best = live ?? (done ? pollBest(done) : undefined);
  if (!best && !isOpen) return null;
  return (
    <section className="panel best-player">
      <h2 className="best-player-title">{tr.rich("⭐ بازیکن برتر هفته {0}", <small>{tr("به انتخاب هواداران")}</small>)}</h2>
      {best && done && (
        <Link href="/ratings/" className="best-player-card">
          <span className="best-player-photo">
            <PlayerPhoto src={photoOf(best)} name={tr.x(best.name)} number={best.number} size={120} />
            <span className="best-player-score">{tr.avg(best.avg)}</span>
          </span>
          <strong>{tr.x(best.name)}</strong>
          <span className="muted">{tr.rich("{0}{1}مقابل {2} · {3} رأی", live ? tr("پیشتاز تا این لحظه · ") : "", done.round ? tr("هفتهٔ {0} · ", tr.num(done.round)) : "", tr.x(done.opponent), tr.num(pollVotes(done.key).length))}</span>
        </Link>
      )}
      {isOpen && (
        <Link href="/ratings/" className="btn btn-primary best-player-cta">{tr.rich("به بازیکنان بازی با {0} نمره بدهید", tr.x(open!.opponent))}</Link>
      )}
    </section>
  );
}
