import type { Metadata } from "next";
import { getTr, useTr } from "@/lib/i18n/server";
import { attemptOf, crosswordMinutes, crosswordOff, crosswordResults, puzzleOf } from "@/lib/crossword";
import { CHECKS, crosswordTable, FULL_POINTS, WORD_POINTS, type CrosswordRow } from "@/lib/crossword-rules";
import { crosswordView } from "@/lib/crossword-view";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { weekStart } from "@/lib/quiz";
import { shareMeta } from "@/lib/seo-site";
import { FanAvatar } from "../predict/ui";
import { Crossword } from "./Game";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("جدول نساجی");
  const description = tr("هر هفته یک جدول کلمات متقاطع از نساجی مازندران و فوتبال؛ با زمان محدود حلش کنید و به جدول برترین‌ها برسید.");
  return { title, description, alternates: tr.alt("/crossword/"), ...shareMeta({ tr, title, description, url: "/crossword/" }) };
}
export const dynamic = "force-dynamic";

export default async function CrosswordPage() {
  const tr = await getTr();
  const fan = await currentFan();
  const ready = !!fan && isRegistered(fan);
  const mine = ready ? attemptOf(fan.id) : undefined;
  const login = !fan
    ? { href: "/predict/login/?next=/crossword/", label: tr("ورود / ثبت‌نام رایگان"), text: tr("برای حل جدول وارد حساب هواداری شوید؛ ثبت‌نام رایگان است.") }
    : !ready
      ? { href: "/predict/me/?welcome=1&next=%2Fcrossword%2F", label: tr("تکمیل ثبت‌نام"), text: tr("اول ثبت‌نام خود را کامل کنید.") }
      : undefined;
  return (
    <div className="quiz">
      <section className="panel">
        <h1>{tr("جدول نساجی")}</h1>
        {crosswordOff() && !mine ? (
          <p className="muted">{tr("جدول فعلاً بسته است.")}</p>
        ) : (
          // The key starts the board again when an admin has given another chance.
          <Crossword key={mine?.start ?? 0} first={mine && crosswordView(mine, puzzleOf())} minutes={crosswordMinutes()} login={login}>
            <p className="pen-intro">{tr("هر هفته یک جدول تازه دربارهٔ نساجی و فوتبال، با زمان محدود. هر هفته یک فرصت دارید.")}</p>
            <ul className="quiz-rules">
              <li>{tr("هر کلمهٔ درست {0} امتیاز؛ حل کامل جدول {1} امتیاز دیگر", tr.num(WORD_POINTS), tr.num(FULL_POINTS))}</li>
              <li>{tr("{0} بار می‌توانید جواب‌ها را بررسی کنید تا خانه‌های اشتباه قرمز شوند", tr.num(CHECKS))}</li>
              <li>{tr("«آ» را همان «ا» و «ئ» را «ی» بنویسید؛ کلمه‌ها پشت سر هم و بدون فاصله‌اند")}</li>
              {tr.lang !== "fa" && <li>{tr("سؤال‌ها و جواب‌های جدول فارسی است.")}</li>}
            </ul>
          </Crossword>
        )}
      </section>
      <section className="panel">
        <h2>{tr("🏆 برترین‌های این هفته")}</h2>
        <Table rows={crosswordTable(crosswordResults(weekStart()))} me={fan?.id} empty={tr("این هفته هنوز کسی جدول را حل نکرده؛ اولین نفر باشید!")} />
      </section>
      <section className="panel">
        <h2>{tr("برترین‌های همهٔ هفته‌ها")}</h2>
        <Table rows={crosswordTable(crosswordResults())} me={fan?.id} empty={tr("هنوز امتیازی ثبت نشده است.")} />
      </section>
    </div>
  );
}

/** The best ten, and the fan's own place when it is lower. */
function Table({ rows, me, empty }: { rows: CrosswordRow[]; me?: string; empty: string }) {
  const tr = useTr();
  const fans = new Map(getFans().filter((f) => !f.blocked).map((f) => [f.id, f]));
  const list = rows.filter((r) => fans.has(r.fanId));
  if (!list.length) return <p className="muted predict-empty">{empty}</p>;
  const mine = me ? list.findIndex((r) => r.fanId === me) : -1;
  const time = (ms: number) => tr.digits(`${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, "0")}`);
  const row = (r: CrosswordRow, i: number) => {
    const f = fans.get(r.fanId)!;
    return (
      <li key={r.fanId} className={r.fanId === me ? "is-me" : ""}>
        <span className={`leaders-rank${i < 3 ? ` top-${i + 1}` : ""}`}>{tr.num(i + 1)}</span>
        <span className="leaders-name"><FanAvatar name={f.name} src={f.avatar} size={28} /> <span>{tr.fan(f.name)}</span></span>
        <span className="leaders-exact" dir="ltr">⏱ {time(r.ms)}</span>
        <strong className="leaders-pts">{tr.num(r.points)}</strong>
      </li>
    );
  };
  return (
    <ol className="leaders">
      {list.slice(0, 10).map(row)}
      {mine >= 10 && row(list[mine], mine)}
    </ol>
  );
}
