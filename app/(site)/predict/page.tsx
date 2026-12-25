import { getTr, getRedirect, type Go } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import Link from "@/lib/i18n/client";
import { Crest, SectionHeader } from "../components";
import { currentFan, isRegistered } from "@/lib/fans";
import { getLeague } from "@/lib/league";
import { fixtureKey, isOpen, pointsFor } from "@/lib/predict-score";
import { contestWeek, getPredictions, seasonTable, weekFixtures, weekTable } from "@/lib/predictions";
import { submitPredictions, logoutFan } from "./actions";
import { FanAvatar, Leaders, Notice, Rules } from "./ui";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("مسابقهٔ پیش‌بینی لیگ برتر");
  const description = tr("نتیجهٔ بازی‌های هر هفتهٔ لیگ برتر را پیش‌بینی کنید، امتیاز بگیرید و در جدول هواداران نساجی اسپرت بالا بروید.");
  return { title, description, alternates: tr.alt("/predict/"), ...shareMeta({ tr, title, description, url: "/predict/" }) };
}

const dayKey = (iso: string) => new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });

export default async function PredictPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const sp = await searchParams;
  const league = getLeague();
  const weeks = [...new Set(league.fixtures.map((f) => f.round).filter((r): r is number => !!r))].sort((a, b) => a - b);
  const current = contestWeek(league.fixtures);
  const asked = Number(sp.week);
  const week = weeks.includes(asked) ? asked : current;
  const fan = await currentFan();
  // Signed in but not registered yet (first and last name): finish that first.
  if (fan && !isRegistered(fan)) redirect("/predict/me/?welcome=1&next=%2Fpredict%2F");

  if (!week) {
    return (
      <div className="predict">
        <h1 className="page-title">{tr("مسابقهٔ پیش‌بینی")}</h1>
        <p className="panel muted">{tr("برنامهٔ بازی‌ها هنوز ثبت نشده است.")}</p>
      </div>
    );
  }

  const matches = weekFixtures(week, league.fixtures);
  const all = getPredictions();
  const mine = new Map(fan ? all.filter((p) => p.fanId === fan.id).map((p) => [p.key, p]) : []);
  const counts = new Map<string, number>();
  for (const p of all) counts.set(p.key, (counts.get(p.key) ?? 0) + 1);
  const anyOpen = matches.some((f) => isOpen(f));
  const myWeek = matches.reduce((s, f) => s + (pointsFor(mine.get(fixtureKey(f)) ?? { home: -1, away: -1 }, f) ?? 0), 0);
  const i = weeks.indexOf(week);
  const prev = weeks[i - 1], next = weeks[i + 1];
  const days = [...new Set(matches.map((m) => dayKey(m.date)))];
  let n = -1;

  return (
    <div className="predict">
      <header className="predict-head">
        <div>
          <p className="predict-kicker">{tr("مسابقهٔ پیش‌بینی هواداران")}</p>
          <h1 className="page-title">{tr.rich("پیش‌بینی هفتهٔ {0} {1}", tr.num(week), <span className="muted">{tr("لیگ برتر")}</span>)}</h1>
        </div>
        <nav className="predict-weeks" aria-label={tr("هفته‌ها")}>
          {prev ? <Link href={`/predict/?week=${prev}#matches`} className="btn btn-sm btn-outline">{tr.rich("→ هفتهٔ {0}", tr.num(prev))}</Link> : <span />}
          {week !== current && current && <Link href="/predict/#matches" className="btn btn-sm btn-outline">{tr("هفتهٔ جاری")}</Link>}
          {next ? <Link href={`/predict/?week=${next}#matches`} className="btn btn-sm btn-outline">{tr.rich("هفتهٔ {0} ←", tr.num(next))}</Link> : <span />}
        </nav>
      </header>
      <Notice sp={sp} />

      <div className="predict-grid">
        <section className="panel" id="matches">
          {fan ? (
            <div className="predict-me">
              <Link href="/predict/me/" className="predict-me-photo" title={tr("پروفایل و عکس")}>
                <FanAvatar name={fan.name} src={fan.avatar} size={44} />
              </Link>
              <p>{tr.rich("سلام {0}! {1}", <b>{fan.name}</b>, myWeek ? <>{tr.rich("امتیاز شما در این هفته: {0}", <b>{tr.num(myWeek)}</b>)}</> : anyOpen ? tr("نتیجه‌ها را بنویسید و ذخیره کنید.") : "")}</p>
              <div className="predict-me-links">
                <Link href="/predict/me/">{tr("پروفایل و عکس")}</Link>
                <form action={logoutFan}><button type="submit">{tr("خروج")}</button></form>
              </div>
            </div>
          ) : (
            <div className="predict-cta">
              <p>{tr("برای شرکت در مسابقه با حساب «بله» یا «تلگرام» وارد شوید؛ چند ثانیه طول می‌کشد و رمز عبور لازم ندارد.")}</p>
              <Link href={`/predict/login/?next=${encodeURIComponent(`/predict/?week=${week}`)}`} className="btn btn-primary">{tr("ورود و شرکت در مسابقه")}</Link>
            </div>
          )}

          <form action={submitPredictions}>
            <input type="hidden" name="week" value={week} />
            {days.map((d) => (
              <div key={d} className="predict-day">
                <h3>{tr.weekday(matches.find((m) => dayKey(m.date) === d)!.date)}</h3>
                <ul className="predict-list">
                  {matches.filter((m) => dayKey(m.date) === d).map((f) => {
                    const key = fixtureKey(f);
                    const p = mine.get(key);
                    const open = isOpen(f);
                    const pts = p ? pointsFor(p, f) : undefined;
                    if (open && fan) n++;
                    const idx = n;
                    return (
                      <li key={key} className={`predict-row${open ? " is-open" : ""}`}>
                        <span className="predict-team"><Crest team={f.home} size={30} /> <span>{tr.x(f.home)}</span></span>
                        <span className="predict-mid">
                          {open && fan ? (
                            <>
                              <input type="hidden" name="key" value={key} />
                              <input name={`h${idx}`} defaultValue={p?.home ?? ""} inputMode="numeric" maxLength={2} aria-label={tr("گل {0}", tr.x(f.home))} autoComplete="off" />
                              <span className="predict-dash">–</span>
                              <input name={`a${idx}`} defaultValue={p?.away ?? ""} inputMode="numeric" maxLength={2} aria-label={tr("گل {0}", tr.x(f.away))} autoComplete="off" />
                            </>
                          ) : open ? (
                            <span className="predict-time">{tr.time(f.date)}</span>
                          ) : (
                            <span className="predict-result">
                              {f.homeScore != null && f.awayScore != null ? (
                                <b dir="ltr">{tr.score(f.homeScore, f.awayScore, "–")}</b>
                              ) : (
                                <b>{tr("شروع شد")}</b>
                              )}
                              {f.status === "live" && <small className="predict-live">{tr.rich("{0} زنده", <span className="live-dot" />)}</small>}
                            </span>
                          )}
                        </span>
                        <span className="predict-team is-away"><span>{tr.x(f.away)}</span> <Crest team={f.away} size={30} /></span>
                        <span className="predict-foot">
                          {open ? (
                            <>{tr.rich("تا ساعت {0} باز است", tr.time(f.date))}</>
                          ) : (
                            <>
                              {p ? <>{tr.rich("پیش‌بینی شما: {0}", <b dir="ltr">{tr.score(p.home, p.away, "–")}</b>)}</> : fan ? tr("پیش‌بینی نکردید") : ""}
                              {pts !== undefined && <span className={`predict-pts pts-${pts}`}>+{tr.num(pts)}</span>}
                              <span className="predict-count">{tr.rich("{0} نفر پیش‌بینی کردند", tr.num(counts.get(key) ?? 0))}</span>
                            </>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            {fan && anyOpen && (
              <button type="submit" className="btn btn-primary predict-save">{tr("ذخیرهٔ پیش‌بینی‌ها")}</button>
            )}
          </form>
        </section>

        <aside className="stack">
          <section className="panel">
            <SectionHeader title={tr("برترین‌های هفتهٔ {0}", tr.num(week))} href={`/predict/table/?week=${week}`} />
            <Leaders rows={weekTable(week)} me={fan?.id} limit={10} empty={tr("بعد از پایان اولین بازی هفته، جدول این هفته پر می‌شود.")} />
          </section>
          <section className="panel">
            <SectionHeader title={tr("برترین‌های فصل")} href="/predict/table/" />
            <Leaders rows={seasonTable()} me={fan?.id} limit={10} empty={tr("هنوز امتیازی ثبت نشده است.")} />
          </section>
          <section className="panel">
            <SectionHeader title={tr("قوانین امتیاز")} />
            <Rules />
          </section>
        </aside>
      </div>
    </div>
  );
}
