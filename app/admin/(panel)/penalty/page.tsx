import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { faDate, faNum } from "@/lib/format";
import { can } from "@/lib/roles";
import { getPenalty, todayShots } from "@/lib/penalty";
import { GOAL_POINTS, penaltyStats, penaltyTable, SHOTS_A_DAY } from "@/lib/penalty-rules";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { givePenaltyShots, startPenaltyRound, switchPenalty } from "./actions";

export const metadata: Metadata = { title: "بازی پنالتی" };
export const dynamic = "force-dynamic";

export default async function PenaltyAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireAccess("publish");
  const d = getPenalty();
  const { round, off } = d;
  const s = penaltyStats(d.totals);
  const table = penaltyTable(d.totals);
  const fans = getFans();
  const names = new Map(fans.map((f) => [f.id, f.name]));
  return (
    <>
      <PageHead title="بازی پنالتی">
        <Link className="a-btn" href="/penalty/" target="_blank">صفحهٔ بازی ↗</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        هر هوادار عضو روزی {faNum(SHOTS_A_DAY)} ضربه دارد (از ساعت ۰۰:۰۰ به وقت تهران) و هر گل {faNum(GOAL_POINTS)} امتیاز. ده نفر اول در صفحهٔ بازی دیده می‌شوند. در
        امتیاز برابر، کسی بالاتر است که با ضربهٔ کمتری گل زده. با شروع دور تازه جدول خالی می‌شود و ده نفر اول دور قبل همین‌جا می‌ماند.
      </p>
      <div className="a-stats">
        <div className="a-card a-stat"><strong>{off ? "بسته" : "باز"}</strong><span>دور {faNum(round)}</span></div>
        <div className="a-card a-stat"><strong>{faNum(s.shots)}</strong><span>ضربه</span></div>
        <div className="a-card a-stat"><strong>{faNum(s.goals)}</strong><span>گل ({faNum(s.percent)}٪)</span></div>
        <div className="a-card a-stat"><strong>{faNum(todayShots(d).length)}</strong><span>ضربهٔ امروز</span></div>
        <div className="a-card a-stat"><strong>{faNum(Object.keys(d.totals).length)}</strong><span>شرکت‌کننده</span></div>
      </div>
      <div className="a-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <form action={switchPenalty}>
          <SubmitButton name="to" value={off ? "on" : "off"}>{off ? "باز کردن بازی" : "بستن بازی"}</SubmitButton>
        </form>
        <form action={startPenaltyRound}>
          <SubmitButton className="a-btn" confirm="دور تازه شروع شود؟ امتیاز همه صفر می‌شود.">شروع دور تازه</SubmitButton>
        </form>
      </div>
      {can(user.role, "users") && fans.length > 0 && (
        <form action={givePenaltyShots} className="a-card a-form-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="a-field">
            <span>فرصت دوبارهٔ امروز برای یک هوادار</span>
            <select name="fan" defaultValue="" required>
              <option value="" disabled>انتخاب هوادار…</option>
              {fans.map((f) => <option key={f.id} value={f.id}>{f.name} · {f.phone}</option>)}
            </select>
          </label>
          <SubmitButton>{faNum(SHOTS_A_DAY)} ضربهٔ دیگر بده</SubmitButton>
        </form>
      )}
      {table.length > 0 && (
        <div className="a-card a-table-wrap">
          <table className="a-table">
            <thead><tr><th>رتبه</th><th>هوادار</th><th>امتیاز</th><th>گل</th><th>ضربه</th></tr></thead>
            <tbody>
              {table.slice(0, 100).map((r, i) => (
                <tr key={r.fanId}><td>{faNum(i + 1)}</td><td>{names.get(r.fanId) ?? "؟"}</td><td>{faNum(r.points)}</td><td>{faNum(r.goals)}</td><td>{faNum(r.shots)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {table.length > 100 && <p className="a-hint">۱۰۰ نفر اول نشان داده شده‌اند.</p>}
      {d.past?.map((p) => (
        <details key={p.round} className="a-card">
          <summary>ده نفر اول دور {faNum(p.round)} (پایان: {faDate(p.ended)})</summary>
          <ol>{p.top.map((r) => <li key={r.fanId}>{names.get(r.fanId) ?? "؟"} · {faNum(r.points)} امتیاز</li>)}</ol>
        </details>
      ))}
    </>
  );
}
