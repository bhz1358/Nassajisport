import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth";
import { fanVia, getFans } from "@/lib/fans";
import { faNum } from "@/lib/format";
import { inviteVia, noInvite, VIAS, VIA_NAME } from "@/lib/invite-plan";
import { getInvites, inviteChannels, waitingInvites } from "@/lib/room-invites";
import { hasSmsKey } from "@/lib/sms-login";
import { openRooms } from "@/lib/voice";
import { VOICE_NAME } from "@/lib/voice-rules";
import { Flash, PageHead } from "../../../ui";
import { AutoRefresh, SubmitButton } from "../../../ui-client";
import { saveInviteSettings } from "../actions";
import { Picker, type Row } from "./Picker";

export const metadata: Metadata = { title: "دعوت هواداران به اتاق" };
export const dynamic = "force-dynamic";

const WHY = { blocked: "غیرفعال", incomplete: "ثبت‌نام ناقص", off: "پیام‌ها را خاموش کرده", unreachable: "راه ارسال ندارد" };

export default async function InvitePage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("users");
  const d = getInvites();
  const can = inviteChannels();
  const rooms = openRooms();
  const inList = new Set(d.list);
  const rows: Row[] = getFans()
    .map((f) => {
      const no = noInvite(f, can);
      const via = inviteVia(f, can);
      return {
        id: f.id,
        name: f.firstName ? `${f.firstName} ${f.lastName ?? ""}`.trim() : f.name,
        phone: f.phone,
        joined: fanVia(f),
        via,
        // Text messages wait only for the approved text: the fan can already be put in the list.
        why: no === "unreachable" && f.sms ? "منتظر پترن پیامک" : no && WHY[no],
        listed: inList.has(f.id),
        selectable: !no || (no === "unreachable" && !!f.sms),
      };
    })
    .sort((a, b) => Number(b.listed) - Number(a.listed) || Number(b.selectable) - Number(a.selectable) || a.name.localeCompare(b.name, "fa"));
  const smsFans = getFans().filter((f) => f.sms && !f.blocked && !(f.baleId || f.baleChat || f.tgId || f.tgChat)).length;
  const waiting = d.rooms.some((r) => waitingInvites(r) > 0);
  return (
    <>
      <PageHead title={`دعوت هواداران به ${VOICE_NAME}`} back="/admin/voice/" />
      <Flash searchParams={searchParams} />
      {waiting && <AutoRefresh every={4} />}

      <form action={saveInviteSettings} className="a-card">
        <h2>وقتی اتاقی ساخته می‌شود، دعوت خودکار برای چه کسانی برود؟</h2>
        {([
          ["list", `فقط هواداران لیست دعوت (الان ${faNum(d.list.length)} نفر)`],
          ["all", "همهٔ هواداران ثبت‌نام‌کرده"],
          ["off", "هیچ‌کس؛ هر بار خودم از همین صفحه می‌فرستم"],
        ] as const).map(([k, label]) => (
          <label key={k} className="a-check"><input type="radio" name="auto" value={k} defaultChecked={d.auto === k} /> {label}</label>
        ))}
        <p className="a-hint">
          هر هوادار یک پیام می‌گیرد: در بله، اگر نبود تلگرام، و اگر فقط با پیامک عضو شده، پیامک. دعوت خودکار برای هر نفر حداکثر ۲ بار در روز است. کسی که «توقف» فرستاده یا
          یادآوری‌ها را خاموش کرده، دعوتی نمی‌گیرد.
        </p>
        <h2 style={{ marginTop: 18 }}>پیامک دعوت {can.sms ? "🟢" : "⚪️"}</h2>
        <p className="a-hint">
          {!hasSmsKey() ? "کلید ملی پیامک روی سرور گذاشته نشده است." : can.sms ? "پیامک دعوت روشن است." : "برای پیامک دعوت، یک پترن (متن تأییدشده) جدا از پترن کد ورود لازم است."}{" "}
          {faNum(smsFans)} هوادار فقط با پیامک عضو شده‌اند و هر پیامک از اعتبار پنل شما کم می‌کند. در ملی پیامک، بخش «وب‌سرویس خدماتی»، این متن را ثبت کنید و بعد از تأیید، شماره‌اش را اینجا بنویسید:
        </p>
        <p style={{ background: "var(--surface-2)", padding: "10px 14px", borderRadius: 10, margin: "10px 0" }}>
          هوادار نساجی، اتاق صوتی «{"{0}"}» در کافه نساجی سایت نساجی اسپرت باز شد. ورود: nassajisport.com/rooms
        </p>
        <div className="a-form-row">
          <label className="a-field"><span>شمارهٔ پترن دعوت (خالی = پیامک نرود)</span><input name="smsBody" dir="ltr" inputMode="numeric" defaultValue={d.smsBody ?? ""} /></label>
          <SubmitButton>ذخیره</SubmitButton>
        </div>
      </form>

      {d.rooms.length > 0 && (
        <div className="a-card">
          <h2>دعوت‌های فرستاده‌شده</h2>
          <div className="a-table-wrap"><table className="a-table">
            <thead><tr><th>اتاق</th>{VIAS.map((v) => <th key={v}>{VIA_NAME[v]}</th>)}<th>در صف</th><th>نرسیده</th></tr></thead>
            <tbody>
              {d.rooms.slice(0, 8).map((r) => (
                <tr key={r.room}>
                  <td>{r.title}</td>
                  {VIAS.map((v) => <td key={v}>{faNum(r.sent[v])}</td>)}
                  <td>{faNum(waitingInvites(r))}</td>
                  <td>
                    {faNum(VIAS.reduce((n, v) => n + r.failed[v], 0))}
                    {VIAS.filter((v) => r.errors[v]).map((v) => <div key={v}><small>{VIA_NAME[v]}: {r.errors[v]}</small></div>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      )}

      <Picker rows={rows} rooms={rooms.map((r) => ({ id: r.id, title: r.title }))} />
    </>
  );
}
