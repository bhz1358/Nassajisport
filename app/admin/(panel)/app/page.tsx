import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth";
import { getAppSummary, onlineNow } from "@/lib/app-stats";
import { faNum } from "@/lib/format";
import { PageHead } from "../../ui";

export const metadata: Metadata = { title: "آمار اپلیکیشن" };
export const dynamic = "force-dynamic";

const dayName = (day: string) =>
  new Date(`${day}T12:00:00+03:30`).toLocaleDateString("fa-IR-u-ca-persian", { timeZone: "Asia/Tehran", weekday: "short", day: "numeric", month: "long" });

function Stat({ value, label, sub }: { value: number; label: string; sub?: string }) {
  return (
    <div className="a-card a-stat">
      <strong>{faNum(value)}</strong>
      <span>{label}</span>
      {sub && <span>{sub}</span>}
    </div>
  );
}

export default async function AppStatsPage() {
  await requireAccess("ads");
  const s = getAppSummary();
  const on = onlineNow();
  const split = (v: { android: number; pwa: number }) => `اندروید ${faNum(v.android)} · وب‌اپ ${faNum(v.pwa)}`;
  const total = (v: { android: number; pwa: number }) => v.android + v.pwa;
  return (
    <>
      <PageHead title="آمار اپلیکیشن" />
      <p className="a-hint">
        دانلود فایل اپ اندروید، گوشی‌هایی که اپ اندروید یا وب‌اپ (نصب از مرورگر) را نصب کرده و باز کرده‌اند، و استفادهٔ روزانه. هر گوشی با یک
        شناسهٔ تصادفی شناخته می‌شود و هیچ اطلاعات شخصی ذخیره نمی‌شود. «نصب» یعنی اپ دست‌کم یک بار روی آن گوشی باز شده است؛ گوشی‌ای که یک سال
        اپ را باز نکند از شمار حذف می‌شود. آمار باز شدن‌ها حداکثر با یک دقیقه تأخیر به‌روز می‌شود. صفحهٔ معرفی و دانلود اپ در سایت:{" "}
        <a href="/app/" target="_blank">
          /app/
        </a>
      </p>

      <h2 className="a-subtitle">آنلاین همین الان</h2>
      <div className="a-stats">
        <Stat value={on.total} label="کل کاربران آنلاین" sub="۳ دقیقهٔ اخیر" />
        <Stat value={on.android} label="در اپ اندروید" />
        <Stat value={on.pwa} label="در وب‌اپ" />
        <Stat value={on.web} label="در سایت (مرورگر)" />
      </div>
      <p className="a-hint">
        <a href="/admin/app/">به‌روزرسانی</a> · کسانی که در ۳ دقیقهٔ اخیر صفحه‌ای از سایت یا اپ را باز و روی صفحه داشته‌اند.
      </p>

      <h2 className="a-subtitle">دانلود و نصب</h2>
      <div className="a-stats">
        <Stat value={s.downloads.total} label="دانلود اپ اندروید (کل)" />
        <Stat value={s.downloads.today} label="دانلود امروز" />
        <Stat value={s.downloads.week} label="دانلود ۷ روز اخیر" />
        <Stat value={s.installs.android} label="گوشی با اپ اندروید" />
        <Stat value={s.installs.pwa} label="گوشی با وب‌اپ" />
      </div>

      <h2 className="a-subtitle">کاربران فعال</h2>
      <div className="a-stats">
        <Stat value={total(s.active.day)} label="امروز" sub={split(s.active.day)} />
        <Stat value={total(s.active.week)} label="۷ روز اخیر" sub={split(s.active.week)} />
        <Stat value={total(s.active.month)} label="۳۰ روز اخیر" sub={split(s.active.month)} />
      </div>

      <h2 className="a-subtitle">۱۴ روز اخیر</h2>
      <div className="a-card a-table-wrap">
        <table className="a-table">
          <thead>
            <tr>
              <th>روز</th>
              <th>دانلود</th>
              <th>نصب جدید اندروید</th>
              <th>نصب جدید وب‌اپ</th>
              <th>کاربر فعال اندروید</th>
              <th>کاربر فعال وب‌اپ</th>
              <th>دفعات باز شدن</th>
            </tr>
          </thead>
          <tbody>
            {s.days.map((d) => (
              <tr key={d.day}>
                <td>{dayName(d.day)}</td>
                <td>{faNum(d.dl)}</td>
                <td>{faNum(d.newA)}</td>
                <td>{faNum(d.newP)}</td>
                <td>{faNum(d.actA)}</td>
                <td>{faNum(d.actP)}</td>
                <td>{faNum(d.openA + d.openP)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
