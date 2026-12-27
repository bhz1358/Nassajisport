import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { crosswordMinutes, crosswordOff, crosswordResults } from "@/lib/crossword";
import { PUZZLES } from "@/lib/crossword-puzzles";
import { crosswordTable, puzzleIndex } from "@/lib/crossword-rules";
import { getFans } from "@/lib/fans";
import { faNum } from "@/lib/format";
import { weekStart } from "@/lib/quiz";
import { can } from "@/lib/roles";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { giveCrosswordAgain, saveCrossword } from "./actions";

export const metadata: Metadata = { title: "جدول نساجی" };
export const dynamic = "force-dynamic";

export default async function CrosswordAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const user = await requireAccess("publish");
  const week = weekStart();
  const results = crosswordResults(week);
  const table = crosswordTable(results);
  const now = puzzleIndex(week, PUZZLES.length);
  const fans = getFans();
  const names = new Map(fans.map((f) => [f.id, f.name]));
  const done = new Set(results.map((r) => r.fanId));
  return (
    <>
      <PageHead title="جدول نساجی">
        <Link className="a-btn" href="/crossword/" target="_blank">صفحهٔ جدول ↗</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        هر شنبه جدول تازه می‌آید و هر هوادار عضو هفته‌ای یک فرصت دارد. {faNum(PUZZLES.length)} جدول آماده است و بعد از آخری دوباره از اول شروع می‌شود. لطفاً
        سؤال‌ها و جواب‌های پایین صفحه را یک بار بخوانید و اگر چیزی دقیق نیست، خبر بدهید تا اصلاح شود.
      </p>
      <div className="a-stats">
        <div className="a-card a-stat"><strong>{faNum(results.length)}</strong><span>شرکت‌کنندهٔ این هفته</span></div>
        <div className="a-card a-stat"><strong>{faNum(results.filter((r) => r.done.solved).length)}</strong><span>حل کامل</span></div>
        <div className="a-card a-stat"><strong>{faNum(now + 1)}</strong><span>جدول این هفته</span></div>
      </div>
      <form action={saveCrossword} className="a-card">
        <label className="a-field"><span>زمان حل (دقیقه)</span><input name="minutes" type="number" min={3} max={60} defaultValue={crosswordMinutes()} required /></label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}><input type="checkbox" name="on" defaultChecked={!crosswordOff()} /> جدول باز باشد</label>
        <SubmitButton>ذخیره</SubmitButton>
      </form>
      {can(user.role, "users") && done.size > 0 && (
        <form action={giveCrosswordAgain} className="a-card a-form-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="a-field">
            <span>فرصت دوبارهٔ این هفته برای یک هوادار</span>
            <select name="fan" defaultValue="" required>
              <option value="" disabled>انتخاب هوادار…</option>
              {fans.filter((f) => done.has(f.id)).map((f) => <option key={f.id} value={f.id}>{f.name} · {f.phone}</option>)}
            </select>
          </label>
          <SubmitButton confirm="نتیجهٔ این هفتهٔ این هوادار پاک شود و دوباره فرصت بگیرد؟">فرصت دوباره</SubmitButton>
        </form>
      )}
      {table.length > 0 && (
        <div className="a-card a-table-wrap">
          <table className="a-table">
            <thead><tr><th>رتبه</th><th>هوادار</th><th>امتیاز</th><th>حل کامل</th><th>زمان</th></tr></thead>
            <tbody>
              {table.slice(0, 100).map((r, i) => (
                <tr key={r.fanId}><td>{faNum(i + 1)}</td><td>{names.get(r.fanId) ?? "؟"}</td><td>{faNum(r.points)}</td><td>{r.solved ? "✅" : "—"}</td><td>{faNum(Math.floor(r.ms / 60_000))} دقیقه و {faNum(Math.floor(r.ms / 1000) % 60)} ثانیه</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {PUZZLES.map((p, i) => (
        <details key={i} className="a-card">
          <summary>سؤال‌ها و جواب‌های جدول {faNum(i + 1)}{i === now ? " (این هفته)" : ""}</summary>
          <ul>{p.words.map((w) => <li key={`${w.n}${w.down}`}>{w.down ? "عمودی" : "افقی"} {faNum(w.n)}: {w.clue} ← <b>{w.answer}</b></li>)}</ul>
        </details>
      ))}
    </>
  );
}
