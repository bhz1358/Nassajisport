import type { Metadata } from "next";
import { requireAccess } from "@/lib/auth";
import { getAppSummary } from "@/lib/app-stats";
import { faDate, faNum, faTime } from "@/lib/format";
import { getNotices, noticeCounts } from "@/lib/notices";
import { appRemindersOn } from "@/lib/app-reminders";
import { tehranDay } from "@/lib/reminder-plan";
import { Field, Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { removeNotice, sendNotice } from "./actions";

export const metadata: Metadata = { title: "ارسال اعلان" };
export const dynamic = "force-dynamic";

export default async function NotifyPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const notices = getNotices();
  const counts = noticeCounts();
  const phones = getAppSummary().active.month.android;
  return (
    <>
      <PageHead title="ارسال اعلان به اپ" />
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        پیام کوتاهی که روی گوشی کاربران اپ اندروید نساجی اسپرت به شکل نوتیفیکیشن نشان داده می‌شود؛ مثل شروع بلیت‌فروشی یا تغییر زمان بازی. گوشی‌ها
        هر حدود ۱۵ دقیقه یک بار پیام تازه را می‌گیرند (گاهی، وقتی گوشی در حالت صرفه‌جویی باتری است، کمی دیرتر). فقط اپ نسخهٔ ۱٫۱ به بعد اعلان می‌گیرد؛
        کاربرانی که نسخهٔ قدیمی دارند داخل اپ پیغام به‌روزرسانی می‌بینند. گوشی‌ای که بیش از دو روز خاموش یا بی‌اینترنت بوده، پیام‌های قدیمی‌تر را
        نمی‌گیرد. حدود {faNum(phones)} گوشی در ۳۰ روز اخیر اپ اندروید را باز کرده‌اند. کنار هر اعلان: «رسیده» یعنی چند گوشی آن را گرفته‌اند و
        نوتیفیکیشن روی آن‌ها نشان داده شده (مگر کاربر اعلان‌های اپ را خاموش کرده باشد)، و «باز شده» یعنی چند نفر روی آن زده‌اند. شمارش از این نسخه به
        بعد است و اعلان‌های قبلی صفر نشان می‌دهند.
      </p>
      <p className="a-hint">
        ⏰ یادآوری مسابقهٔ پیش‌بینی هم خودکار به شکل اعلان فرستاده می‌شود: هوادار عضوی که داخل اپ (نسخهٔ ۱٫۲ به بعد) وارد حسابش شده، حدود ۲ ساعت قبل از
        اولین بازیِ پیش‌بینی‌نشدهٔ روز یک یادآوری می‌گیرد؛ روزی یک بار، مثل یادآوری بله. امروز {faNum(appRemindersOn(tehranDay(Date.now())))} نفر این
        یادآوری را در اپ گرفته‌اند. خاموش کردن یادآوری‌ها در بخش «مسابقهٔ پیش‌بینی» هر دو را خاموش می‌کند.
      </p>
      <p className="a-hint">
        ⚽ در جریان بازی نساجی، هر گلی که نساجی بزند یا بخورد خودکار با نتیجه اعلان می‌شود (از نتایج زنده؛ در فهرست پایین با نام «پخش زنده»). اپ نسخهٔ ۱٫۵
        وقت بازی حدود هر ۲ دقیقه سر می‌زند؛ نسخه‌های قبلی هر ۱۵ دقیقه.
      </p>

      <form action={sendNotice} className="a-card">
        <div className="a-grid-fields">
          <Field label="عنوان" hint="خط اول نوتیفیکیشن؛ خالی بماند «نساجی اسپرت» می‌شود">
            <input name="title" maxLength={80} placeholder="نساجی اسپرت" />
          </Field>
          <Field label="لینک (اختیاری)" hint="با زدن روی اعلان این صفحه باز می‌شود؛ مثلاً /league/">
            <input name="url" dir="ltr" placeholder="/" />
          </Field>
          <Field label="متن اعلان" wide>
            <textarea name="body" rows={3} maxLength={400} required placeholder="هوادار عزیز، بلیت‌فروشی دیدار نساجی و نفت آبادان آغاز شد." />
          </Field>
        </div>
        <SubmitButton>ارسال اعلان</SubmitButton>
      </form>

      <h2 className="a-subtitle">اعلان‌های فرستاده‌شده</h2>
      <div className="a-card a-table-wrap">
        {notices.length ? (
          <table className="a-table">
            <tbody>
              {notices.map((n) => (
                <tr key={n.id}>
                  <td>
                    <strong>{n.title}</strong>
                    <div>{n.body}</div>
                    {n.url && (
                      <div className="muted" dir="ltr">
                        {n.url}
                      </div>
                    )}
                  </td>
                  <td className="a-notice-stats">
                    <span>
                      📲 رسیده به <b>{faNum(counts[n.id]?.d ?? 0)}</b> گوشی
                    </span>
                    <span>
                      👆 باز شده: <b>{faNum(counts[n.id]?.o ?? 0)}</b>
                      {(counts[n.id]?.d ?? 0) > 0 && ` (٪${faNum(Math.round(((counts[n.id]?.o ?? 0) / counts[n.id]!.d) * 100))})`}
                    </span>
                  </td>
                  <td className="muted">
                    {faDate(n.at)} {faTime(n.at)}
                    {n.by ? ` · ${n.by}` : ""}
                  </td>
                  <td>
                    <form action={removeNotice}>
                      <input type="hidden" name="id" value={n.id} />
                      <button className="a-btn a-btn-small a-btn-danger" title="گوشی‌هایی که هنوز آن را نگرفته‌اند، دیگر نمی‌گیرند">
                        حذف
                      </button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="a-hint">هنوز اعلانی فرستاده نشده است.</p>
        )}
      </div>
    </>
  );
}
