import type { Metadata } from "next";
import Link from "next/link";
import { Flash, PageHead } from "../../ui";
import { requireAccess } from "@/lib/auth";
import { faDate } from "@/lib/format";
import { getReports } from "@/lib/match-reports";
import { draftTarget, getDraft } from "@/lib/sheet-import";
import { SubmitButton } from "../../ui-client";
import { readSheetUpload, rereadChannelSheet } from "./actions";
import { isoToJalaliParts } from "@/lib/jalali";
import { telegramState } from "@/lib/telegram-sync";

export const metadata: Metadata = { title: "گزارش بازی‌ها" };

export default async function ReportsAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("squad");
  const reports = [...getReports()].sort((a, b) => b.date.localeCompare(a.date));
  const draft = getDraft();
  const tg = telegramState();
  return (
    <>
      <PageHead title="گزارش بازی‌ها">
        <Link href="/admin/match-reports/new/" className="a-btn a-btn-primary">گزارش تازه</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <form action={readSheetUpload} className="a-card">
        <h2>ثبت ترکیب از روی برگهٔ گزارش مسابقه</h2>
        <p className="a-hint">
          عکس برگهٔ رسمی پیش از بازی (همان که ترکیب دو تیم، ذخیره‌ها، کادر فنی و داوران در آن است) را بدهید. سایت خودش آن را می‌خواند،
          بازی را در برنامه پیدا می‌کند و فرم گزارش را پر می‌کند؛ شما فقط نگاه می‌کنید و ذخیره می‌زنید. عکس صاف و از روبه‌رو بهتر خوانده
          می‌شود. خواندن حدود ۱۰ تا ۳۰ ثانیه طول می‌کشد.
        </p>
        <p className="a-hint">
          از کانال تلگرام هم می‌شود: عکس برگه را با هشتگ <b>#ترکیب</b> در کانال بگذارید. روز بازی نساجی کانال هر چند دقیقه بررسی
          می‌شود (از ۵ ساعت پیش از بازی تا ۲ ساعت بعد). عکس و متن پست خوانده و گزارش بازی <b>خودکار منتشر</b> می‌شود؛ فهرست نام‌هایی که باید
          نگاه کنید برای ادمین‌های پشتیبان در بله می‌رود. گزارشی که خودتان ذخیره کرده باشید عوض نمی‌شود.
          پست‌هایی که روز بازی با <b>#گزارش_متنی</b> بگذارید، هر کدام یک خط به «گزارش متنی» زیر گزارش همان بازی اضافه می‌کنند.
        </p>
        <input type="file" name="sheet" accept="image/*" required />
        <SubmitButton pendingText="در حال خواندن برگه…">خواندن برگه</SubmitButton>
        {draft && (
          <p className="a-hint">
            یک خواندنِ ذخیره‌نشده هست:{" "}
            <Link href={`/admin/match-reports/${encodeURIComponent(draftTarget(draft))}/?draft=1`}>ادامهٔ بررسی {draft.report.home.team} - {draft.report.away.team}</Link>
          </p>
        )}
      </form>
      {tg.lastSheet && (
        <form action={rereadChannelSheet} className="a-card">
          <p className="a-hint">
            آخرین پست #ترکیب کانال: {faDate(tg.lastSheet.at)} ساعت {isoToJalaliParts(tg.lastSheet.at).time} —{" "}
            {tg.lastSheet.error ? `خوانده نشد: ${tg.lastSheet.error}` : `خوانده شد (${tg.lastSheet.teams})`}
          </p>
          {tg.lastSheet.files?.length ? (
            <SubmitButton className="a-btn" pendingText="در حال خواندن دوباره…">خواندن دوباره از کانال</SubmitButton>
          ) : (
            tg.lastSheet.error && <p className="a-hint">برای خواندن دوباره، متن همان پست را در کانال کمی ویرایش کنید (مثلاً یک فاصله اضافه کنید)؛ چند دقیقه بعد دوباره خوانده می‌شود.</p>
          )}
        </form>
      )}
      <div className="a-card">
        <p className="a-hint">
          ترکیب دو تیم، ذخیره‌ها، کادر فنی و داوران هر بازی (از برگهٔ رسمی گزارش مسابقه). در سایت: <a href="/match-reports/" target="_blank">/match-reports/</a> — برای منوی سایت از بخش «منوها»
          پیوندی به همین آدرس بسازید. ترکیب نساجی در هر گزارش، فهرست «نمرهٔ هواداران» همان بازی هم می‌شود.
        </p>
        {reports.length ? (
          <table className="a-table">
            <tbody>
              {reports.map((r) => (
                <tr key={r.id}>
                  <td>{r.round ? `هفتهٔ ${r.round}` : ""}</td>
                  <td>
                    <Link href={`/admin/match-reports/${encodeURIComponent(r.id)}/`}>{r.home.team} - {r.away.team}</Link>
                  </td>
                  <td>{faDate(r.date)}</td>
                  <td><a href={`/match-reports/${encodeURIComponent(r.id)}/`} target="_blank">نمایش در سایت</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="a-hint">هنوز گزارشی ثبت نشده است.</p>
        )}
      </div>
    </>
  );
}
