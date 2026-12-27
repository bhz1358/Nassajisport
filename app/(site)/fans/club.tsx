import { getTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { currentFan, isRegistered } from "@/lib/fans";
import { getPredictions, seasonTable } from "@/lib/predictions";
import { fixtureKey } from "@/lib/predict-score";
import { fanStreak, getQuestions, todayFor } from "@/lib/quiz";
import { currentPoll, isOpenPoll, latestClosedPoll, openDuePolls, photoOf, pollBest, pollVotes } from "@/lib/ratings";
import { attemptOf, crosswordOff } from "@/lib/crossword";
import { canHost, openRooms, voiceOn } from "@/lib/voice";
import { VOICE_NAME } from "@/lib/voice-rules";
import { fanToday, getPenalty, shotsFor } from "@/lib/penalty";
import { GOAL_POINTS, SHOTS_A_DAY } from "@/lib/penalty-rules";
import { navPath } from "@/lib/nav-icons";
import { Crest } from "../components";
import { openPredictions } from "../home";
import { HomeMessages } from "../messages/wall";
import { PlayerPhoto } from "../ratings/PlayerPhoto";

const Icon = ({ name }: { name: Parameters<typeof navPath>[0] }) => (
  <span className="club-icon" aria-hidden="true">
    <svg viewBox="0 0 24 24" width="26" height="26"><path d={navPath(name)} fill="currentColor" fillRule="evenodd" /></svg>
  </span>
);

/** This week's contest; for the club's own match the fan's score, or empty boxes to fill. */
async function Predict() {
  const tr = await getTr();
  const p = openPredictions();
  if (!p) return null;
  const fan = await currentFan();
  const mine = fan && p.club ? getPredictions().find((x) => x.fanId === fan.id && x.key === fixtureKey(p.club!)) : undefined;
  return (
    <div className="club-predict">
      <h3>{tr("پیش‌بینی هفتهٔ {0}", tr.num(p.week))}</h3>
      <p>{p.open ? tr("{0} بازی منتظر پیش‌بینی شماست", tr.num(p.open)) : tr("نتایج و جدول برترین‌ها را ببینید")}</p>
      {p.club && (
        <div className="club-guess">
          <Crest team={p.club.home} size={44} />
          <b>{mine ? tr.num(mine.home) : tr("؟")}</b>
          <span aria-hidden="true">-</span>
          <b>{mine ? tr.num(mine.away) : tr("؟")}</b>
          <Crest team={p.club.away} size={44} />
        </div>
      )}
      <Link href={p.open ? "/predict/" : "/predict/table/"} className="btn btn-gold">{!p.open ? tr("جدول") : mine ? tr("تغییر پیش‌بینی") : tr("ثبت پیش‌بینی")}</Link>
    </div>
  );
}

/** The week's best player by the fans; while a poll is open its leader and the way to rate. */
async function BestPlayer() {
  const tr = await getTr();
  openDuePolls();
  const open = currentPoll();
  const voting = open && isOpenPoll(open) ? open : undefined;
  const leader = voting ? pollBest(voting) : undefined;
  const done = leader ? voting : latestClosedPoll();
  const best = leader ?? (done ? pollBest(done) : undefined);
  if (!best && !voting) return null;
  return (
    <div className="club-row">
      {best ? <PlayerPhoto src={photoOf(best)} name="" number={best.number} size={56} /> : <Icon name="star" />}
      <div>
        <h3>{best ? tr.x(best.name) : tr("نمره به بازیکنان")}</h3>
        <p>
          {best && done
            ? tr("{0} · {1} رأی", leader ? tr("پیشتاز بازیکن هفته") : tr("بازیکن برتر هفته به انتخاب هواداران"), tr.num(pollVotes(done.key).length))
            : tr("بازی با {0}", tr.x(voting!.opponent))}
        </p>
      </div>
      {best && <strong className="club-score">{tr.avg(best.avg)}</strong>}
      <Link href="/ratings/" className="btn btn-line">{voting ? tr("نمره بده") : tr("نمره‌ها")}</Link>
    </div>
  );
}

async function Quiz() {
  const tr = await getTr();
  if (!getQuestions().some((q) => !q.off)) return null;
  const fan = await currentFan();
  const t = fan && isRegistered(fan) ? todayFor(fan) : undefined;
  const streak = t ? fanStreak(fan!.id) : 0;
  return (
    <div className="club-row">
      <Icon name="quiz" />
      <div>
        <h3>{tr("نساجی‌شناسی امروز")}</h3>
        <p>
          {t?.answer
            ? `${t.answer.ok ? tr("جواب امروز درست بود ✅") : tr("جواب امروز را دادید")}${streak ? tr(" · 🔥 {0} روز", tr.num(streak)) : ""}`
            : tr("یک سؤال دربارهٔ تاریخ نساجی")}
        </p>
      </div>
      <Link href="/quiz/" className="btn btn-line">{t?.answer ? tr("جدول") : tr("جواب بده")}</Link>
    </div>
  );
}

async function Penalty() {
  const tr = await getTr();
  const d = getPenalty();
  if (d.off) return null;
  const fan = await currentFan();
  const left = fan ? shotsFor(fan.id, d) - fanToday(fan.id).length : SHOTS_A_DAY;
  const points = fan ? (d.totals[fan.id]?.goals ?? 0) * GOAL_POINTS : 0;
  return (
    <div className="club-row">
      <Icon name="league" />
      <div>
        <h3>{tr("بازی پنالتی")}</h3>
        <p>
          {left > 0 ? tr("امروز {0} ضربه دارید", tr.num(left)) : tr("ضربه‌های امروز را زدید")}
          {points > 0 && ` · ${tr("{0} امتیاز", tr.num(points))}`}
        </p>
      </div>
      <Link href="/penalty/" className="btn btn-line">{left > 0 ? tr("بزن") : tr("جدول")}</Link>
    </div>
  );
}

async function WeekCrossword() {
  const tr = await getTr();
  if (crosswordOff()) return null;
  const fan = await currentFan();
  const a = fan ? attemptOf(fan.id) : undefined;
  return (
    <div className="club-row">
      <Icon name="grid" />
      <div>
        <h3>{tr("جدول نساجی")}</h3>
        <p>{a?.done ? tr("این هفته {0} امتیاز گرفتید", tr.num(a.done.points)) : a ? tr("زمان شما در حال گذشتن است!") : tr("جدول این هفته منتظر شماست")}</p>
      </div>
      <Link href="/crossword/" className="btn btn-line">{a?.done ? tr("جدول") : a ? tr("ادامه") : tr("حل کن")}</Link>
    </div>
  );
}

/** Voice rooms, first in the list while one is open. */
async function Voice() {
  const tr = await getTr();
  if (!voiceOn()) return null;
  const rooms = openRooms();
  const fan = await currentFan();
  return (
    <div className="club-row">
      <Icon name="stand" />
      <div>
        <h3>{tr(VOICE_NAME)}</h3>
        <p>{rooms.length ? tr("🔴 زنده: {0}", rooms[0].title) : tr("اتاق صوتی هواداران؛ بیا و حرف بزن")}</p>
      </div>
      <Link href={rooms.length === 1 ? `/rooms/${rooms[0].id}/` : "/rooms/"} className="btn btn-line">{rooms.length ? tr("ورود به اتاق") : fan && canHost(fan.id) ? tr("ساختن اتاق") : tr("ببین")}</Link>
    </div>
  );
}

async function TopFan() {
  const tr = await getTr();
  const first = seasonTable()[0];
  return (
    <div className="club-row">
      <Icon name="cup" />
      <div>
        <h3>{tr("برترین‌های پیش‌بینی")}</h3>
        <p>{first ? tr("نفر اول: {0} با {1} امتیاز", tr.fan(first.name), tr.num(first.points)) : tr("هنوز کسی امتیاز نگرفته؛ اولین نفر باشید")}</p>
      </div>
      <Link href="/predict/table/" className="btn btn-line">{tr("رتبه‌ها")}</Link>
    </div>
  );
}

/** «باشگاه هواداران»: everything a fan can do, in one place (home page and /fans/). */
export async function FanClub({ page = false }: { page?: boolean }) {
  const tr = await getTr();
  const H = page ? "h1" : "h2";
  const live = voiceOn() && openRooms().length > 0;
  return (
    <section className="club bleed" aria-labelledby="club-title">
      <div className="container">
        <H id="club-title" className="club-title">{tr("باشگاه هواداران")}</H>
        <p className="club-sub">{tr("هر هفته بازی کن، رأی بده و حرفت را به تیم برسان")}</p>
        <div className="club-grid">
          <Predict />
          <div className="club-rows">
            {live && <Voice />}
            <BestPlayer />
            <Quiz />
            <Penalty />
            <WeekCrossword />
            {!live && <Voice />}
            <TopFan />
          </div>
          <HomeMessages />
        </div>
      </div>
    </section>
  );
}
