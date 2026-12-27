import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { faDate, faNum } from "@/lib/format";
import { penaltyRound } from "@/lib/penalty";
import { penaltyStats } from "@/lib/penalty-rules";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { startPenaltyRound, switchPenalty } from "./actions";

export const metadata: Metadata = { title: "بازی پنالتی" };
export const dynamic = "force-dynamic";

const RESULT = { goal: "⚽ گل", save: "🧤 مهار شد", over: "بیرون رفت" };

export default async function PenaltyAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const { round, off, shots } = penaltyRound();
  const s = penaltyStats(shots);
  const names = new Map(getFans().map((f) => [f.id, f.name]));
  return (
    <>
      <PageHead title="بازی پنالتی">
        <Link className="a-btn" href="/penalty/" target="_blank">صفحهٔ بازی ↗</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        هر هوادار عضو فقط یک ضربه دارد. نتیجه را سرور تعیین می‌کند و با بستن صفحه یا گوشی دیگر عوض نمی‌شود. اگر دور تازه شروع کنید، همه یک ضربهٔ دیگر می‌گیرند و
        آمار از صفر شروع می‌شود.
      </p>
      <div className="a-stats">
        <div className="a-card a-stat"><strong>{off ? "بسته" : "باز"}</strong><span>دور {faNum(round)}</span></div>
        <div className="a-card a-stat"><strong>{faNum(s.shots)}</strong><span>ضربه</span></div>
        <div className="a-card a-stat"><strong>{faNum(s.goals)}</strong><span>گل ({faNum(s.percent)}٪)</span></div>
      </div>
      <div className="a-card" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <form action={switchPenalty}>
          <SubmitButton name="to" value={off ? "on" : "off"}>{off ? "باز کردن بازی" : "بستن بازی"}</SubmitButton>
        </form>
        <form action={startPenaltyRound}>
          <SubmitButton className="a-btn" confirm="دور تازه شروع شود؟ همهٔ هوادارها دوباره یک ضربه می‌گیرند.">شروع دور تازه</SubmitButton>
        </form>
      </div>
      {shots.length > 0 && (
        <div className="a-card a-table-wrap">
          <table className="a-table">
            <thead><tr><th>هوادار</th><th>نتیجه</th><th>تاریخ</th></tr></thead>
            <tbody>
              {shots.slice(0, 200).map((x) => (
                <tr key={x.fanId}><td>{names.get(x.fanId) ?? "؟"}</td><td>{RESULT[x.result]}</td><td>{faDate(x.at)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {shots.length > 200 && <p className="a-hint">۲۰۰ ضربهٔ آخر نشان داده شده است.</p>}
    </>
  );
}
