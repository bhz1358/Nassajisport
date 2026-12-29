import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getFans } from "@/lib/fans";
import { faNum, faShortDate, faTime } from "@/lib/format";
import { getVoice, roomCounts, voiceAnswers, voiceReady } from "@/lib/voice";
import { endOf, LIMIT, MAX_CHOICES, MAX_ROOMS, MAX_SPEAKERS, MINUTE_CHOICES, VOICE_NAME, type Limit, type VoiceRoom } from "@/lib/voice-rules";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { closeReport, closeRoom, saveHost, saveVoice } from "./actions";

export const metadata: Metadata = { title: "اتاق‌های صوتی" };
export const dynamic = "force-dynamic";

const WHY: Record<NonNullable<VoiceRoom["endedBy"]>, string> = { host: "مدیر اتاق بست", admin: "از پنل بسته شد", empty: "مدیر اتاق رفته بود", time: "زمان اتاق تمام شد" };

const people = (n: number) => (n ? `${faNum(n)} هوادار` : "نامحدود");
const minutes = (n: number) => (n ? `${faNum(n)} دقیقه` : "نامحدود");
/** How many fans a room takes and how long it stays open. `std`: what "default" means here; without it one of the numbers is chosen. */
function LimitFields({ now, std }: { now?: Partial<Limit>; std?: Limit }) {
  const field = (key: keyof Limit, label: string, choices: number[], say: (n: number) => string) => (
    <label className="a-field" style={{ minWidth: 150 }}>
      <span>{label}</span>
      <select name={key} defaultValue={now?.[key] ?? ""}>
        {std && <option value="">پیش‌فرض ({say(std[key])})</option>}
        {choices.map((c) => <option key={c} value={c}>{say(c)}</option>)}
      </select>
    </label>
  );
  return <>{field("max", "ظرفیت اتاق (غیر از مدیر)", MAX_CHOICES, people)}{field("minutes", "اتاق چند دقیقه باز باشد", MINUTE_CHOICES, minutes)}</>;
}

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
  const std: Limit = { max: v.std?.max ?? LIMIT.max, minutes: v.std?.minutes ?? LIMIT.minutes };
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
        <p className="a-hint">در هر اتاق {faNum(MAX_SPEAKERS)} نفر هم‌زمان حرف می‌زنند و بقیه گوش می‌دهند؛ حداکثر {faNum(MAX_ROOMS)} اتاق با هم باز است. اگر مدیر اتاق ۵ دقیقه نباشد، اتاق خودش بسته می‌شود. صدا ضبط نمی‌شود.</p>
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
            <thead><tr><th>موضوع</th><th>مدیر</th><th>شروع</th><th>پایان</th><th>حاضران</th><th></th></tr></thead>
            <tbody>
              {open.map((r) => (
                <tr key={r.id}>
                  <td><Link href={`/rooms/${r.id}/`} target="_blank">{r.title}</Link>{r.about && <><br /><small>{r.about}</small></>}</td><td>{name(r.host)}</td><td>{when(r.at)}</td><td>{Number.isFinite(endOf(r)) ? faTime(new Date(endOf(r)).toISOString()) : "نامحدود"}</td><td>{faNum(counts[r.id] ?? 0)} <small>(ظرفیت: {people(r.max ?? LIMIT.max)})</small></td>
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
        <h3>پیش‌فرض همهٔ اتاق‌ها</h3>
        <div className="a-form-row" style={{ marginBottom: 12 }}><LimitFields now={std} /></div>
        <p className="a-hint">برای کسانی که پایین‌تر اندازهٔ جدا ندارند، و برای درخواست‌هایی که در تلگرام تأیید می‌کنید. ۱۵، ۱۰ و ۵ دقیقه مانده به پایان، به همهٔ افراد اتاق یادآوری می‌شود. اتاق نامحدود یادآوری ندارد و وقتی بسته می‌شود که مدیرش آن را ببندد یا ۵ دقیقه نباشد؛ هرچه افراد بیشتر، فشار روی اینترنت سرور هم بیشتر.</p>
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
          <LimitFields std={std} />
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
            <form action={saveHost} className="a-form-row">
              <input type="hidden" name="fan" value={id} />
              <LimitFields std={std} />
              <SubmitButton name="to" value="on">اجازه بده</SubmitButton>
              <SubmitButton name="to" value="off" className="a-btn">رد کردن</SubmitButton>
            </form>
          </div>
        ))}
        {v.hosts.length > 0 && <><h3 style={{ marginTop: 18 }}>اجازه دارند</h3><p className="a-hint">با «ذخیره»، اتاقی که همین حالا باز دارند هم تغییر می‌کند؛ زمان از لحظهٔ باز شدن اتاق حساب می‌شود.</p></>}
        {v.hosts.map((id) => (
          <form key={id} action={saveHost} className="a-form-row" style={{ marginTop: 10, alignItems: "center" }}>
            <input type="hidden" name="fan" value={id} />
            <span style={{ flex: 1 }}>{name(id)} · <span dir="ltr">{byId.get(id)?.phone}</span></span>
            <LimitFields now={v.limits?.[id]} std={std} />
            <SubmitButton name="to" value="on">ذخیره</SubmitButton>
            <SubmitButton name="to" value="off" className="a-btn" confirm="اجازهٔ ساختن اتاق از این هوادار گرفته شود؟">گرفتن اجازه</SubmitButton>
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
