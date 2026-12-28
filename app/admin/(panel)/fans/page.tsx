import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { requireAccess } from "@/lib/auth";
import { removeAvatar } from "@/lib/fan-avatar";
import { fanVia, getFans, isRegistered, saveFans, type Fan } from "@/lib/fans";
import { str } from "@/lib/form";
import { faDate, faNum } from "@/lib/format";
import { getPredictions } from "@/lib/predictions";
import { getVotes } from "@/lib/ratings";
import { hostState, voiceReady } from "@/lib/voice";
import { saveHost } from "../voice/actions";

export const metadata: Metadata = { title: "هواداران" };
const BACK = "/admin/fans/";

async function toggleBlock(fd: FormData) {
  "use server";
  await requireAccess("users");
  const id = str(fd, "id");
  saveFans(getFans().map((f) => (f.id === id ? { ...f, blocked: !f.blocked } : f)));
  redirect(`${BACK}?ok=saved`);
}

async function clearAvatar(fd: FormData) {
  "use server";
  await requireAccess("users");
  removeAvatar(str(fd, "id"));
  redirect(`${BACK}?ok=saved`);
}

const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).toLowerCase();
const FILTERS = [
  ["all", "همه"],
  ["registered", "ثبت‌نام کامل"],
  ["incomplete", "بدون نام و نام خانوادگی"],
  ["photo", "با عکس"],
  ["blocked", "غیرفعال"],
] as const;

/** Whether the fan may open voice rooms, with the button that changes it. */
function RoomRight({ id, state }: { id: string; state: ReturnType<typeof hostState> }) {
  return (
    <form action={saveHost}>
      <input type="hidden" name="from" value="fans" /><input type="hidden" name="fan" value={id} />
      <input type="hidden" name="to" value={state === "host" ? "off" : "on"} />
      {state === "asked" && <span className="a-tag">درخواست داده</span>}{" "}
      <SubmitButton className="a-btn a-btn-small" pendingText="…">{state === "host" ? "گرفتن اجازه" : "اجازهٔ ساخت"}</SubmitButton>
    </form>
  );
}

/** The fans' database: everyone who signed in with their phone (Bale, Telegram or SMS). Admins only. */
export default async function FansPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("users");
  const sp = await searchParams;
  const all = getFans();
  const preds = new Map<string, number>();
  for (const p of getPredictions()) preds.set(p.fanId, (preds.get(p.fanId) ?? 0) + 1);
  const votes = new Map<string, number>();
  for (const v of getVotes()) votes.set(v.fanId, (votes.get(v.fanId) ?? 0) + 1);

  const filter = FILTERS.some(([k]) => k === sp.f) ? sp.f : "all";
  const q = norm((sp.q ?? "").trim());
  const match = (f: Fan) =>
    (filter === "all" ||
      (filter === "registered" && isRegistered(f)) ||
      (filter === "incomplete" && !isRegistered(f)) ||
      (filter === "photo" && !!f.avatar) ||
      (filter === "blocked" && !!f.blocked)) &&
    (!q || norm(`${f.firstName ?? ""} ${f.lastName ?? ""} ${f.name} ${f.phone}`).includes(q));
  const rooms = voiceReady();
  const rows = [...all].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).filter(match);
  const week = Date.now() - 7 * 86_400_000;
  const stat = (n: number, label: string) => (
    <div className="a-card a-stat">
      <strong>{faNum(n)}</strong>
      <span>{label}</span>
    </div>
  );

  return (
    <>
      <PageHead title="هواداران (بانک کاربران)" />
      <Flash searchParams={searchParams} />
      <div className="a-stats" style={{ marginBottom: 16 }}>
        {stat(all.length, "کل هواداران")}
        {stat(all.filter(isRegistered).length, "ثبت‌نام کامل")}
        {stat(all.filter((f) => f.avatar).length, "با عکس")}
        {stat(all.filter((f) => f.baleId || f.baleChat).length, "ورود با بله")}
        {stat(all.filter((f) => f.tgId || f.tgChat).length, "ورود با تلگرام")}
        {stat(all.filter((f) => f.sms).length, "ورود با پیامک")}
        {stat(all.filter((f) => Date.parse(f.createdAt) > week).length, "عضو ۷ روز اخیر")}
      </div>

      <section className="a-card">
        <form className="a-row a-fans-search" method="get">
          <input name="q" defaultValue={sp.q ?? ""} placeholder="جستجو: نام، نام خانوادگی یا شماره" aria-label="جستجو" />
          <select name="f" defaultValue={filter} aria-label="فیلتر">
            {FILTERS.map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <button type="submit" className="a-btn">نمایش</button>
          <a className="a-btn a-btn-primary" href={`/admin/fans/export/?f=${filter}&q=${encodeURIComponent(sp.q ?? "")}`}>دانلود فایل اکسل (CSV)</a>
        </form>
        <p className="a-hint">
          {faNum(rows.length)} نفر · شماره‌ها اطلاعات شخصی هواداران است؛ فقط برای تماس با برندگان و پشتیبانی استفاده شود و فایل دانلودی را جایی منتشر نکنید.
        </p>
        {rows.length ? (
          <div className="a-table-wrap">
            <table className="a-table a-fans">
              <thead>
                <tr>
                  <th>عکس</th><th>نام و نام خانوادگی</th><th>نام نمایشی</th><th>شماره</th><th>ورود با</th>
                  <th>عضویت</th><th>آخرین ورود</th><th>پیش‌بینی</th><th>نمره‌دهی</th>{rooms && <th>اتاق صوتی</th>}<th></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((f) => (
                  <tr key={f.id} className={f.blocked ? "is-off" : ""}>
                    <td>
                      {f.avatar ? (
                        <form action={clearAvatar} className="a-fan-photo">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <a href={f.avatar} target="_blank" rel="noopener"><img src={f.avatar} alt="" width={40} height={40} /></a>
                          <input type="hidden" name="id" value={f.id} />
                          <SubmitButton className="a-btn a-btn-small a-btn-danger" pendingText="…" confirm="عکس این هوادار حذف شود؟">حذف</SubmitButton>
                        </form>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td>{isRegistered(f) ? `${f.firstName} ${f.lastName}` : <span className="a-tag">ثبت‌نام ناقص</span>}</td>
                    <td>{f.name} {f.blocked && <span className="a-tag">غیرفعال</span>}</td>
                    <td dir="ltr">{f.phone}</td>
                    <td>{fanVia(f)}</td>
                    <td>{faDate(f.createdAt)}</td>
                    <td>{f.lastLoginAt ? faDate(f.lastLoginAt) : "—"}</td>
                    <td>{faNum(preds.get(f.id) ?? 0)}</td>
                    <td>{faNum(votes.get(f.id) ?? 0)}</td>
                    {rooms && (
                      <td>
                        <RoomRight id={f.id} state={hostState(f.id)} />
                      </td>
                    )}
                    <td>
                      <form action={toggleBlock}>
                        <input type="hidden" name="id" value={f.id} />
                        <SubmitButton className={`a-btn a-btn-small${f.blocked ? "" : " a-btn-danger"}`} pendingText="…" confirm={f.blocked ? undefined : `«${f.name}» غیرفعال شود؟ (دیگر نمی‌تواند وارد شود)`}>
                          {f.blocked ? "فعال کردن" : "غیرفعال کردن"}
                        </SubmitButton>
                      </form>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="a-hint">هوادار با این مشخصات پیدا نشد.</p>
        )}
        <p className="a-hint">جدول امتیازها و یادآوری‌ها در <Link href="/admin/predict/">مسابقهٔ پیش‌بینی</Link>.</p>
      </section>
    </>
  );
}
