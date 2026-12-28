import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { faNum, faShortDate, faTime } from "@/lib/format";
import { getVoice, roomCounts, voiceAnswers, voiceReady } from "@/lib/voice";
import { MAX_LISTENERS, MAX_ROOMS, MAX_SPEAKERS, VOICE_NAME, type VoiceRoom } from "@/lib/voice-rules";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { closeReport, closeRoom, saveHost, saveVoice } from "./actions";

export const metadata: Metadata = { title: "اتاق‌های صوتی" };
export const dynamic = "force-dynamic";

const WHY: Record<NonNullable<VoiceRoom["endedBy"]>, string> = { host: "مدیر اتاق بست", admin: "از پنل بسته شد", empty: "مدیر اتاق رفته بود", time: "بعد از ۴ ساعت بسته شد" };

export default async function VoiceAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("users");
  const v = getVoice();
  const ready = voiceReady();
  const answers = ready && (await voiceAnswers());
  const counts = await roomCounts();
  const fans = getFans();
  const byId = new Map(fans.map((f) => [f.id, f]));
  const name = (id: string) => byId.get(id)?.name ?? "؟";
  const open = v.rooms.filter((r) => !r.ended);
  const past = v.rooms.filter((r) => r.ended).slice(0, 30);
  const reports = v.reports.filter((r) => !r.done);
  const asks = (v.asks ?? []).filter((id) => byId.has(id));
  const when = (iso: string) => `${faShortDate(iso)}، ${faTime(iso)}`;
  return (
    <>
      <PageHead title={`اتاق‌های صوتی (${VOICE_NAME})`}>
        <Link className="a-btn a-btn-primary" href="/admin/voice/invite/">دعوت هواداران</Link>
        {ready && <Link className="a-btn" href="/rooms/" target="_blank">صفحهٔ اتاق‌ها ↗</Link>}
      </PageHead>
      <Flash searchParams={searchParams} />
      <div className="a-card">
        {!ready ? (
          <p>⚪️ سرور صدا هنوز نصب نشده و این بخش در سایت دیده نمی‌شود. روی سرور این دستور را اجرا کنید: <code dir="ltr">bash deploy/voice.sh</code></p>
        ) : answers ? (
          <p>🟢 سرور صدا روشن است. اگر کسی وارد اتاق می‌شود ولی صدا وصل نمی‌شود، پورت‌های صدا (UDP 7882 و TCP 7881) از اینترنت به سرور نمی‌رسد.</p>
        ) : (
          <p>🔴 سرور صدا جواب نمی‌دهد. روی سرور ببینید: <code dir="ltr">systemctl status livekit</code></p>
        )}
        <p className="a-hint">در هر اتاق {faNum(MAX_SPEAKERS)} نفر هم‌زمان حرف می‌زنند و تا {faNum(MAX_LISTENERS)} نفر گوش می‌دهند؛ حداکثر {faNum(MAX_ROOMS)} اتاق با هم باز است. اگر مدیر اتاق ۵ دقیقه نباشد، اتاق خودش بسته می‌شود. صدا ضبط نمی‌شود.</p>
      </div>

      {reports.length > 0 && (
        <div className="a-card">
          <h2>گزارش‌های تخلف</h2>
          <div className="a-table-wrap"><table className="a-table">
            <thead><tr><th>زمان</th><th>اتاق</th><th>دربارهٔ</th><th>متن</th><th>فرستنده</th><th></th></tr></thead>
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{when(r.at)}</td><td>{r.title}</td>
                  <td>{r.who ? <>{name(r.who)}<br /><small dir="ltr">{byId.get(r.who)?.phone}</small></> : "کل اتاق"}</td>
                  <td>{r.text}</td><td>{name(r.by)}</td>
                  <td><form action={closeReport}><input type="hidden" name="id" value={r.id} /><SubmitButton>رسیدگی شد</SubmitButton></form></td>
                </tr>
              ))}
            </tbody>
          </table></div>
          <p className="a-hint">برای بستن کامل حساب یک هوادار: <Link href="/admin/fans/">هواداران</Link> ← مسدود کردن. اگر در اتاقی باشد تا یک دقیقه بیرون می‌رود.</p>
        </div>
      )}

      {open.length > 0 && (
        <div className="a-card">
          <h2>اتاق‌های باز</h2>
          <div className="a-table-wrap"><table className="a-table">
            <thead><tr><th>موضوع</th><th>مدیر</th><th>شروع</th><th>حاضران</th><th></th></tr></thead>
            <tbody>
              {open.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/rooms/${r.id}/`} target="_blank">{r.title}</Link></td><td>{name(r.host)}</td><td>{when(r.at)}</td><td>{faNum(counts[r.id] ?? 0)}</td>
                  <td><form action={closeRoom}><input type="hidden" name="room" value={r.id} /><SubmitButton confirm="این اتاق برای همه بسته شود؟">بستن اتاق</SubmitButton></form></td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      <form action={saveVoice} className="a-card">
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}><input type="checkbox" name="on" defaultChecked={!v.off} /> بخش اتاق صوتی روشن باشد (با خاموش کردن، اتاق‌های باز هم تا یک دقیقه بسته می‌شوند)</label>
        <label style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 12 }}><input type="checkbox" name="everyone" defaultChecked={!!v.everyone} /> هر هوادار عضو بتواند اتاق بسازد</label>
        <SubmitButton>ذخیره</SubmitButton>
      </form>

      <div className="a-card">
        <h2>چه کسانی می‌توانند اتاق بسازند؟</h2>
        {v.everyone && <p className="a-hint">الان همهٔ هواداران عضو می‌توانند؛ این فهرست وقتی به کار می‌آید که گزینهٔ بالا خاموش باشد.</p>}
        <form action={saveHost} className="a-form-row">
          <input type="hidden" name="to" value="on" />
          <label className="a-field">
            <span>هوادار</span>
            <select name="fan" defaultValue="" required>
              <option value="" disabled>انتخاب هوادار…</option>
              {fans.filter((f) => !v.hosts.includes(f.id)).map((f) => <option key={f.id} value={f.id}>{f.name} · {f.phone}</option>)}
            </select>
          </label>
          <SubmitButton>اجازه بده</SubmitButton>
        </form>
        {asks.length > 0 && <h3 style={{ marginTop: 18 }}>درخواست‌های ساخت اتاق</h3>}
        {asks.length > 0 && <p className="a-hint">جواب شما در بله یا تلگرام به هوادار گفته می‌شود. کسی که رد شود، یک هفته بعد می‌تواند دوباره درخواست بدهد.</p>}
        {asks.map((id) => (
          <div key={id} className="a-form-row" style={{ marginTop: 10, alignItems: "center" }}>
            <span style={{ flex: 1 }}>
              {name(id)} · <span dir="ltr">{byId.get(id)?.phone}</span>
              {v.askText?.[id] && <><br /><small>موضوع: {v.askText[id]}</small></>}
            </span>
            {["on", "off"].map((to) => (
              <form key={to} action={saveHost}>
                <input type="hidden" name="to" value={to} /><input type="hidden" name="fan" value={id} />
                <SubmitButton>{to === "on" ? "اجازه بده" : "رد کردن"}</SubmitButton>
              </form>
            ))}
          </div>
        ))}
        {v.hosts.length > 0 && <h3 style={{ marginTop: 18 }}>اجازه دارند</h3>}
        {v.hosts.map((id) => (
          <form key={id} action={saveHost} className="a-form-row" style={{ marginTop: 10, alignItems: "center" }}>
            <input type="hidden" name="to" value="off" /><input type="hidden" name="fan" value={id} />
            <span style={{ flex: 1 }}>{name(id)} · <span dir="ltr">{byId.get(id)?.phone}</span></span>
            <SubmitButton>گرفتن اجازه</SubmitButton>
          </form>
        ))}
      </div>

      {past.length > 0 && (
        <div className="a-card">
          <h2>اتاق‌های گذشته</h2>
          <div className="a-table-wrap"><table className="a-table">
            <thead><tr><th>موضوع</th><th>مدیر</th><th>شروع</th><th>مدت</th><th>بیشترین حاضران</th><th>پایان</th></tr></thead>
            <tbody>
              {past.map((r) => (
                <tr key={r.id}><td>{r.title}</td><td>{name(r.host)}</td><td>{when(r.at)}</td><td>{faNum(Math.round((Date.parse(r.ended!) - Date.parse(r.at)) / 60_000))} دقیقه</td><td>{faNum(r.peak)}</td><td>{r.endedBy ? WHY[r.endedBy] : ""}</td></tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}
    </>
  );
}
