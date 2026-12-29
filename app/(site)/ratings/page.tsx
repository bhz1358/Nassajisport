import { type Tr, getTr, getRedirect, type Go } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import Link from "@/lib/i18n/client";
import { SectionHeader } from "../components";
import { currentFan, isRegistered } from "@/lib/fans";
import { currentPoll, isOpenPoll, openDuePolls, photoOf, pollBest, pollResults, pollVotes, seasonRatings } from "@/lib/ratings";
import { Notice } from "../predict/ui";
import { PlayerPhoto } from "./PlayerPhoto";
import { RateSave } from "./RateSave";
import { submitRatings } from "./actions";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("نمرهٔ هواداران به بازیکنان نساجی");
  const description = tr("بعد از هر بازی به بازیکنان نساجی از ۱ تا ۱۰ نمره بدهید و بازیکن برتر هفته را به انتخاب هواداران مشخص کنید.");
  return { title, description, alternates: tr.alt("/ratings/"), ...shareMeta({ tr, title, description, url: "/ratings/" }) };
}

/** «نساجی ۲ - ۱ ملوان», with the teams named in the page's language. */
const pollTitle = (tr: Tr, p: { match: string; score?: string }) => {
  if (tr.lang === "fa") return p.score ?? p.match;
  const m = p.score?.match(/^(.+?) ([\d۰-۹]+) - ([\d۰-۹]+) (.+)$/);
  if (m) return `${tr.x(m[1])} ${tr.digits(m[2])} - ${tr.digits(m[3])} ${tr.x(m[4])}`;
  return p.match.split(" - ").map((t) => tr.x(t)).join(" - ");
};

const SCORES = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];

export default async function RatingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const sp = await searchParams;
  openDuePolls();
  const poll = currentPoll();
  const fan = await currentFan();
  // Signed in but not registered yet (first and last name): finish that first.
  if (fan && !isRegistered(fan)) redirect("/predict/me/?welcome=1&next=%2Fratings%2F");
  const season = seasonRatings().filter((r) => r.role === "player").slice(0, 10);

  if (!poll) {
    return (
      <div className="ratings">
        <h1 className="page-title">{tr("نمرهٔ هواداران به بازیکنان")}</h1>
        <p className="panel muted">{tr("بعد از پایان بازی بعدی نساجی، نمره‌دهی همین‌جا باز می‌شود.")}</p>
      </div>
    );
  }

  const open = isOpenPoll(poll);
  const votes = pollVotes(poll.key);
  const mine = fan ? votes.find((v) => v.fanId === fan.id) : undefined;
  const showResults = !open || !!mine;
  const res = pollResults(poll);
  const best = pollBest(poll);

  return (
    <div className="ratings">
      <header className="predict-head">
        <div>
          <p className="predict-kicker">{tr.rich("نمرهٔ هواداران{0}", poll.round ? tr(" · هفتهٔ {0}", tr.num(poll.round)) : "")}</p>
          <h1 className="page-title">{pollTitle(tr, poll)}</h1>
        </div>
      </header>
      <Notice sp={sp} />
      <div className="predict-grid">
        <section className="panel" id="rate">
          {open ? (
            <p className="ratings-status">{tr.rich("{0} نمره‌دهی تا {1} باز است · {2} هوادار نمره داده‌اند", <span className="live-dot" />, tr.date(poll.closesAt), tr.num(votes.length))}</p>
          ) : (
            <p className="ratings-status">{tr.rich("نمره‌دهی تمام شد · {0} هوادار نمره دادند", tr.num(votes.length))}</p>
          )}
          {!open && mine && <p className="ratings-mine-note">{tr("نمره‌های شما ثبت شده است و فقط قابل دیدن است؛ مهلت تغییرش تمام شده.")}</p>}
          {open && !fan && (
            <div className="predict-cta">
              <p>{tr("برای نمره دادن با حساب «بله» یا «تلگرام» وارد شوید (همان حساب مسابقهٔ پیش‌بینی).")}</p>
              <Link href="/predict/login/?next=/ratings/" className="btn btn-primary">{tr("ورود و نمره دادن")}</Link>
            </div>
          )}
          {open && fan ? (
            <form action={submitRatings}>
              <input type="hidden" name="poll" value={poll.key} />
              <p className="muted ratings-help">{tr("به هر کس که بازی‌اش را دیده‌اید از ۱ (ضعیف) تا ۱۰ (عالی) نمره بدهید؛ لازم نیست به همه نمره بدهید.")}</p>
              <ul className="ratings-list">
                {poll.candidates.map((c) => {
                  const r = res.find((x) => x.id === c.id);
                  return (
                    <li key={c.id} className="ratings-row">
                      <PlayerPhoto src={photoOf(c)} name={tr.x(c.name)} number={c.number} size={48} />
                      <span className="ratings-who">
                        <b>{tr.x(c.name)}</b>
                        <small>{c.role === "coach" ? tr("سرمربی") : c.number ? tr("شمارهٔ {0}", tr.num(c.number)) : tr("بازیکن")}</small>
                      </span>
                      {showResults && r?.count ? <span className="ratings-avg" title={tr("{0} نمره", tr.num(r.count))}>{tr.avg(r.avg)}</span> : <span />}
                      <fieldset className="ratings-scale">
                        <legend className="sr-only">{tr.rich("نمرهٔ {0}", tr.x(c.name))}</legend>
                        {SCORES.map((n) => (
                          <label key={n} className={n < 5 ? "is-low" : n < 7 ? "is-mid" : n < 9 ? "is-good" : "is-top"}>
                            <input type="radio" name={`s_${c.id}`} value={n} defaultChecked={mine?.scores[c.id] === n} />
                            <span>{tr.num(n)}</span>
                          </label>
                        ))}
                      </fieldset>
                    </li>
                  );
                })}
              </ul>
              <RateSave total={poll.candidates.length} label={mine ? tr("به‌روزرسانی نمره‌ها") : tr("ثبت نمره‌ها")} />
              {!mine && <p className="muted ratings-help">{tr("میانگین نمره‌ها بعد از ثبت نمرهٔ شما نمایش داده می‌شود.")}</p>}
            </form>
          ) : showResults ? (
            <ol className="ratings-results">
              {res.filter((r) => r.count > 0).map((r) => (
                <li key={r.id} className={best?.id === r.id ? "is-best" : ""}>
                  <PlayerPhoto src={photoOf(r)} name={tr.x(r.name)} number={r.number} size={44} />
                  <span className="ratings-who">
                    <b>{tr.x(r.name)}{best?.id === r.id ? " ⭐" : ""}</b>
                    <small>{tr.rich("{0} · {1} نمره", r.role === "coach" ? tr("سرمربی") : r.number ? tr("شمارهٔ {0}", tr.num(r.number)) : tr("بازیکن"), tr.num(r.count))}</small>
                    {mine?.scores[r.id] ? <small className="ratings-mine">{tr.rich("نمرهٔ شما: {0}", tr.num(mine.scores[r.id]))}</small> : null}
                  </span>
                  <span className="ratings-bar"><span style={{ width: `${r.avg * 10}%` }} /></span>
                  <span className="ratings-avg">{tr.avg(r.avg)}</span>
                </li>
              ))}
            </ol>
          ) : null}
        </section>
        <aside className="stack">
          {season.length > 0 && (
            <section className="panel">
              <SectionHeader title={tr("برترین‌های فصل از نگاه هواداران")} />
              <ol className="leaders">
                {season.map((r, i) => (
                  <li key={r.id}>
                    <span className={`leaders-rank${i < 3 ? ` top-${i + 1}` : ""}`}>{tr.num(i + 1)}</span>
                    <span className="leaders-name"><PlayerPhoto src={photoOf(r)} name={tr.x(r.name)} size={28} /> <span>{tr.x(r.name)}</span></span>
                    <span className="leaders-exact">{r.best ? tr("{0} بار برتر", tr.num(r.best)) : tr("{0} بازی", tr.num(r.matches))}</span>
                    <strong className="leaders-pts">{tr.avg(r.avg)}</strong>
                  </li>
                ))}
              </ol>
            </section>
          )}
          <section className="panel">
            <SectionHeader title={tr("چطور کار می‌کند؟")} />
            <ul className="predict-rules">
              <li>{tr("بعد از سوت پایان هر بازی نساجی، نمره‌دهی خودکار باز می‌شود و تا ۴۸ ساعت (دو روز) بعد از شروع بازی باز می‌ماند.")}</li>
              <li>{tr("به بازیکنانی که در بازی حاضر بودند و سرمربی از ۱ تا ۱۰ نمره بدهید.")}</li>
              <li>{tr("بازیکن با بالاترین میانگین، «بازیکن برتر هفته به انتخاب هواداران» در صفحهٔ اول می‌شود.")}</li>
              <li>{tr("هر هوادار یک بار نمره می‌دهد و تا پایان مهلت می‌تواند تغییرش دهد؛ بعد از آن نمره‌ها بسته می‌شوند و فقط دیده می‌شوند.")}</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
