import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getNews } from "@/lib/content";
import { faDate, faNum, faTime } from "@/lib/format";
import { LANG_INFO, OTHER_LANGS } from "@/lib/i18n/config";
import { hasTranslator, pendingPosts, translateSettings, translateState } from "@/lib/translate";
import { getPostTranslations, getTexts, sourceHash, type PostText } from "@/lib/translations";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { runNow, saveSettingsAction, saveText, translateOlder } from "./actions";

export const metadata: Metadata = { title: "ترجمه" };
export const dynamic = "force-dynamic";

const PER_PAGE = 30;
const stateOf = (t: PostText | undefined, src: string) => (!t ? "ترجمه نشده" : t.src !== src ? "متن فارسی عوض شده" : t.edited ? "ویرایش‌شده" : "ترجمه شده");

export default async function TranslationsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const sp = await searchParams;
  const s = translateSettings();
  const st = translateState();
  const ready = hasTranslator();
  const done = getPostTranslations();
  const news = getNews();
  const pages = Math.max(1, Math.ceil(news.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(sp.page) || 1));
  const q = (sp.q ?? "").trim();
  const texts = Object.entries(getTexts()).filter(([k, t]) => !q || [k, t.en, t.ar].some((x) => x?.toLowerCase().includes(q.toLowerCase())));
  return (
    <>
      <PageHead title="ترجمهٔ سایت به انگلیسی و عربی">
        <a className="a-btn" href="/en/" target="_blank">سایت انگلیسی ↗</a>
        <a className="a-btn" href="/ar/" target="_blank">سایت عربی ↗</a>
      </PageHead>
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        منوها، دکمه‌ها، جدول و نام تیم‌ها از قبل ترجمه شده‌اند. خبرها را سرویس ترجمه خودکار ترجمه می‌کند و هر خبر تا وقتی ترجمه نشده در سایت انگلیسی و عربی با متن
        فارسی‌اش دیده می‌شود. ترجمه‌ای که شما ویرایش کنید دیگر خودکار عوض نمی‌شود.
      </p>

      {!ready && (
        <div className="a-card">
          <strong>سرویس ترجمه هنوز وصل نیست</strong>
          <p className="a-hint">
            <strong>رایگان:</strong> مترجم روی همین سرور نصب می‌شود (حدود ۴٫۵ گیگ حافظهٔ آزاد می‌خواهد). در پوشهٔ سایت بزنید:
          </p>
          <pre dir="ltr">sudo bash deploy/translator.sh</pre>
          <p className="a-hint">
            <strong>یا سرویس بیرونی:</strong> در سرور، فایل <code dir="ltr">/etc/nassaji.env</code> را باز کنید و این سه خط را با مشخصاتی که از سرویس ترجمه گرفته‌اید اضافه کنید، بعد سایت را به‌روز یا
            <code dir="ltr"> systemctl restart nassaji </code> کنید. کلید را جای دیگری (پنل، چت) ننویسید.
          </p>
          <pre dir="ltr">{"TRANSLATE_API_URL=https://…/v1\nTRANSLATE_API_KEY=…\nTRANSLATE_MODEL=…"}</pre>
          <p className="a-hint">هر سرویسی که با قالب «OpenAI chat completions» کار کند و از سرور شما باز شود مناسب است. بدون آن هم می‌توانید ترجمه را خودتان در همین صفحه بنویسید.</p>
        </div>
      )}

      <div className="a-card">
        <strong>وضعیت</strong>
        <p>
          {st.running ? `در حال ترجمه${st.now ? `: ${st.now}` : "…"}` : `${faNum(pendingPosts().length)} ترجمه در صف است.`}
          {st.lastOk && ` آخرین ترجمهٔ موفق: ${faDate(st.lastOk)}، ${faTime(st.lastOk)}.`}
          {!!st.tokens && ` مصرف از آخرین راه‌اندازی سایت: ${faNum(st.tokens)} توکن.`}
        </p>
        {st.lastError && (
          <p className="a-flash is-error">
            آخرین خطا ({faDate(st.lastErrorAt!)}، {faTime(st.lastErrorAt!)}): {st.lastError}
          </p>
        )}
        <form action={saveSettingsAction} className="a-row">
          <label><input type="checkbox" name="on" defaultChecked={s.on} /> ترجمهٔ خودکار روشن باشد</label>
          <label>
            چند خبر آخر خودکار ترجمه شود؟ <input type="number" name="window" min={0} max={300} defaultValue={s.window} dir="ltr" />
          </label>
          <SubmitButton>ذخیره</SubmitButton>
        </form>
        <p className="a-hint">هر خبر دو بار ترجمه می‌شود (انگلیسی و عربی) و {process.env.TRANSLATE_LOCAL === "1" ? "مترجم روی همین سرور و رایگان است؛ عدد بزرگ‌تر یعنی زمان بیشتر." : "هزینه‌اش را سرویس ترجمه حساب می‌کند؛ عدد بزرگ‌تر یعنی هزینهٔ بیشتر."}</p>
        <div className="a-row">
          <form action={runNow}><SubmitButton>همین حالا ترجمه کن</SubmitButton></form>
          <form action={translateOlder} className="a-row">
            <input type="number" name="n" min={1} max={200} defaultValue={20} dir="ltr" aria-label="تعداد خبر قدیمی" />
            <SubmitButton>ترجمهٔ این تعداد خبر قدیمی‌تر</SubmitButton>
          </form>
        </div>
      </div>

      <h2>خبرها</h2>
      <div className="a-table-wrap">
        <table className="a-table">
          <thead>
            <tr>
              <th>خبر</th>
              {OTHER_LANGS.map((l) => <th key={l}>{l === "en" ? "انگلیسی" : "عربی"}</th>)}
            </tr>
          </thead>
          <tbody>
            {news.slice((page - 1) * PER_PAGE, page * PER_PAGE).map((p) => {
              const src = sourceHash(p);
              return (
                <tr key={p.id}>
                  <td><Link href={`/admin/translations/${p.id}/`}>{p.title}</Link></td>
                  {OTHER_LANGS.map((l) => <td key={l}><Link href={`/admin/translations/${p.id}/#${l}`}>{stateOf(done[p.id]?.[l], src)}</Link></td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {pages > 1 && (
        <nav className="a-tabs">
          {page > 1 && <Link href={`?page=${page - 1}`}>→ جدیدتر</Link>}
          <span>صفحهٔ {faNum(page)} از {faNum(pages)}</span>
          {page < pages && <Link href={`?page=${page + 1}`}>قدیمی‌تر ←</Link>}
        </nav>
      )}

      <h2 id="texts">نام‌ها و متن‌های کوتاه</h2>
      <p className="a-hint">نام بازیکنان، سؤال‌های نساجی‌شناسی و مانند آن که خودکار ترجمه شده‌اند. اگر نامی اشتباه نوشته شده، همین‌جا درستش کنید.</p>
      <form className="a-row">
        <input name="q" defaultValue={q} placeholder="جست‌وجو در متن‌ها…" aria-label="جست‌وجو در متن‌ها" />
        <button className="a-btn">جست‌وجو</button>
      </form>
      {!texts.length && <p className="a-empty">هنوز متنی ترجمه نشده است.</p>}
      {texts.slice(0, 60).map(([k, t]) => (
        <form key={k} action={saveText} className="a-card a-translate-text">
          <input type="hidden" name="key" value={k} />
          <strong>{k}</strong>
          {OTHER_LANGS.map((l) => (
            <label key={l}>
              <span>{LANG_INFO[l].name}</span>
              <input name={l} defaultValue={t[l] ?? ""} dir={LANG_INFO[l].dir} lang={l} />
            </label>
          ))}
          <SubmitButton>ذخیره</SubmitButton>
        </form>
      ))}
      {texts.length > 60 && <p className="a-hint">{faNum(texts.length - 60)} متن دیگر هم هست؛ برای دیدنشان جست‌وجو کنید.</p>}
    </>
  );
}
