import type { Metadata } from "next";
import { getTr, useTr } from "@/lib/i18n/server";
import { currentFan, getFans, isRegistered } from "@/lib/fans";
import { fanToday, getPenalty, shotsFor } from "@/lib/penalty";
import { GOAL_POINTS, penaltyStats, penaltyTable, SHOTS_A_DAY, type PenaltyRow } from "@/lib/penalty-rules";
import { shareMeta } from "@/lib/seo-site";
import { FanAvatar } from "../predict/ui";
import { PenaltyGame } from "./Game";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const title = tr("بازی پنالتی");
  const description = tr("هر روز پنج پنالتی بزنید، برای هر گل امتیاز بگیرید و به جدول بهترین پنالتی‌زن‌های هوادار نساجی برسید.");
  return { title, description, alternates: tr.alt("/penalty/"), ...shareMeta({ tr, title, description, url: "/penalty/" }) };
}
export const dynamic = "force-dynamic";

export default async function PenaltyPage() {
  const tr = await getTr();
  const fan = await currentFan();
  const ready = !!fan && isRegistered(fan);
  const d = getPenalty();
  const today = ready ? fanToday(fan.id) : [];
  const last = today.at(-1);
  const stats = penaltyStats(d.totals);
  const login = !fan
    ? { href: "/predict/login/?next=/penalty/", label: tr("ورود / ثبت‌نام رایگان"), text: tr("برای زدن ضربه وارد حساب هواداری شوید؛ ثبت‌نام رایگان است.") }
    : !ready
      ? { href: "/predict/me/?welcome=1&next=%2Fpenalty%2F", label: tr("تکمیل ثبت‌نام"), text: tr("اول ثبت‌نام خود را کامل کنید.") }
      : undefined;
  return (
    <div className="quiz">
      <section className="panel">
        <h1>{tr("بازی پنالتی")}</h1>
        <p className="pen-intro">
          {tr("هر روز {0} ضربه دارید و هر گل {1} امتیاز دارد. ضربهٔ بلند سخت‌تر مهار می‌شود، ولی شاید از بالای دروازه برود.", tr.num(SHOTS_A_DAY), tr.num(GOAL_POINTS))}
        </p>
        {d.off ? (
          <p className="muted">{tr("بازی پنالتی فعلاً بسته است.")}</p>
        ) : (
          <PenaltyGame total={fan ? shotsFor(fan.id, d) : SHOTS_A_DAY} today={today.map((s) => s.result)} last={last && { zone: last.zone, keeper: last.keeper, result: last.result }} login={login} />
        )}
      </section>
      <section className="panel">
        <h2>{tr("🏆 بهترین پنالتی‌زن‌ها")}</h2>
        <Table rows={penaltyTable(d.totals)} me={fan?.id} />
        {stats.shots > 0 && (
          <p className="muted pen-all">{tr("تا حالا {0} ضربه زده شده و {1} تا گل شده ({2}٪).", tr.num(stats.shots), tr.num(stats.goals), tr.num(stats.percent))}</p>
        )}
      </section>
    </div>
  );
}

/** The best ten, and the fan's own place when it is lower. */
function Table({ rows, me }: { rows: PenaltyRow[]; me?: string }) {
  const tr = useTr();
  const fans = new Map(getFans().filter((f) => !f.blocked).map((f) => [f.id, f]));
  const list = rows.filter((r) => fans.has(r.fanId));
  if (!list.length) return <p className="muted predict-empty">{tr("هنوز کسی گل نزده؛ اولین نفر باشید!")}</p>;
  const mine = me ? list.findIndex((r) => r.fanId === me) : -1;
  const row = (r: PenaltyRow, i: number) => {
    const f = fans.get(r.fanId)!;
    return (
      <li key={r.fanId} className={r.fanId === me ? "is-me" : ""}>
        <span className={`leaders-rank${i < 3 ? ` top-${i + 1}` : ""}`}>{tr.num(i + 1)}</span>
        <span className="leaders-name"><FanAvatar name={f.name} src={f.avatar} size={28} /> <span>{tr.fan(f.name)}</span></span>
        <span className="leaders-exact">{tr("{0} گل از {1}", tr.num(r.goals), tr.num(r.shots))}</span>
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
