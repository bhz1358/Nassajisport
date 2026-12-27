import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Field, Flash, PageHead } from "../../ui";
import { AutoRefresh, CheckAll, SubmitButton } from "../../ui-client";
import { requireAccess } from "@/lib/auth";
import { str, withError } from "@/lib/form";
import { faDate } from "@/lib/format";
import { isoToJalaliParts } from "@/lib/jalali";
import { backfillRunning, backfillState, botInfo, hasToken, startBackfill, startPreview, syncTelegram, telegramState, type PastKind } from "@/lib/telegram-sync";
import { jalaliPartsToIso } from "@/lib/jalali";
import { photoCleanup } from "@/lib/photo-cleanup";
import { faNum } from "@/lib/format";
import { writeStore } from "@/lib/store";

export const metadata: Metadata = { title: "تلگرام" };

const BACK = "/admin/telegram/";
/** A new address each time: a redirect to the very same page would leave the old one on screen. */
const pastPage = () => `${BACK}?t=${Date.now()}#past`;

/** What the bot saw in plain words: posts read, posts skipped for lacking ✅, other chats. */
function seenText(seen: number, withoutMark: number, otherChats: string[], created = 0, updated = 0) {
  const parts = [
    seen ? `ربات ${seen} پست تازه از کانال دید` : "ربات از آخرین بررسی پست تازه‌ای در کانال ندیده",
    withoutMark ? `${withoutMark} پست با ✅ یا 🎱 شروع نمی‌شد و خبر نشد` : "",
    created || updated ? `${created} خبر تازه ساخته شد${updated ? ` و ${updated} خبر به‌روز شد` : ""}` : "",
    otherChats.length ? `پست‌هایی هم از ${otherChats.join("، ")} آمد که چون کانال تنظیم‌شده نیست نادیده گرفته شد` : "",
  ];
  return parts.filter(Boolean).join("؛ ") + ".";
}

async function previewPast(fd: FormData) {
  "use server";
  await requireAccess("publish");
  const from = jalaliPartsToIso(str(fd, "from"), "00:00");
  const to = jalaliPartsToIso(str(fd, "to"), "23:59");
  if (!from || !to) redirect(withError(BACK, "تاریخ شروع و پایان را به شکل ۱۴۰۵/۰۷/۰۱ وارد کنید.") + "#past");
  if (Date.parse(from) > Date.parse(to)) redirect(withError(BACK, "تاریخ شروع بعد از تاریخ پایان است.") + "#past");
  const r = startPreview(from, to, str(fd, "kind") === "midnight" ? "midnight" : "news");
  if (!r.ok) redirect(withError(BACK, r.error) + "#past");
  redirect(pastPage());
}

async function runPast(fd: FormData) {
  "use server";
  await requireAccess("publish");
  const ids = fd.getAll("ids").map(Number).filter(Number.isInteger);
  const r = startBackfill(ids, str(fd, "mode") === "draft" ? "draft" : "publish");
  if (!r.ok) redirect(withError(BACK, r.error) + "#past");
  redirect(pastPage());
}

async function saveSettings(fd: FormData) {
  "use server";
  await requireAccess("publish");
  const channel = str(fd, "channel").replace(/^https?:\/\/t\.me\//i, "").replace(/^@/, "").trim();
  if (channel && !/^(-?\d{5,}|[A-Za-z][A-Za-z0-9_]{3,31})$/.test(channel)) redirect(withError(BACK, "آیدی کانال را مثل @nassajisport یا لینک t.me/nassajisport وارد کنید."));
  const every = [15, 30, 60].includes(Number(str(fd, "every"))) ? Number(str(fd, "every")) : 30;
  writeStore("telegram", { ...telegramState(), channel, every, enabled: fd.get("enabled") === "on" });
  redirect(`${BACK}?ok=saved`);
}

async function testConnection() {
  "use server";
  await requireAccess("publish");
  let name = "";
  try {
    name = (await botInfo()).username;
  } catch (e) {
    redirect(withError(BACK, (e as Error).message));
  }
  redirect(`${BACK}?ok=${encodeURIComponent(`اتصال برقرار است. ربات: @${name}`)}`);
}

async function checkNow() {
  "use server";
  await requireAccess("publish");
  const r = await syncTelegram();
  if (!r.ok) redirect(withError(BACK, r.error));
  redirect(`${BACK}?ok=${encodeURIComponent(seenText(r.seen, r.withoutMark, r.otherChats, r.created, r.updated))}`);
}

export default async function TelegramPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const s = telegramState();
  const cleaned = photoCleanup();
  const token = hasToken();
  return (
    <>
      <PageHead title="تلگرام" />
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        پست‌های کانال که <b>با ✅ شروع می‌شوند</b> خودکار و مستقیم در سایت منتشر می‌شوند (بدون پیش‌نویس): خط اول (جلوی ✅) تیتر است و بقیه متن خبر. عکس پست (یا اولین عکس آلبوم) در کادر
        سایت قرار می‌گیرد، بالای صفحهٔ خبر می‌آید و خبر تا دو روز جزو اولین اسلایدهای بالای صفحهٔ اصلی است؛ پست بدون عکس یک کاور با رنگ و لوگوی نساجی می‌گیرد. سئو، برچسب‌ها و دسته خودکار است. اگر پستی بعداً در کانال ویرایش
        شود، خبر سایت هم به‌روز می‌شود. پست‌هایی که <b>با 🎱 شروع می‌شوند</b> به همین شکل فقط در بخش «روایات نیمه شب» منتشر می‌شوند و در صفحهٔ اصلی نمی‌آیند.
      </p>

      {!token && (
        <div className="a-flash is-error">
          توکن ربات روی سرور تنظیم نشده. در فایل <code dir="ltr">/etc/nassaji.env</code> یک خط <code dir="ltr">TELEGRAM_BOT_TOKEN=…</code> اضافه کنید و سرویس را
          دوباره راه‌اندازی کنید (<code dir="ltr">sudo systemctl restart nassaji</code>). توکن را در پنل یا چت ننویسید.
        </div>
      )}

      <div className="a-grid-2">
        <form action={saveSettings} className="a-card">
          <h2>تنظیمات</h2>
          <label className="a-check">
            <input type="checkbox" name="enabled" defaultChecked={s.enabled} /> خواندن خودکار کانال روشن باشد
          </label>
          <Field label="کانال" hint="فقط پست‌های این کانال خوانده می‌شود">
            <input name="channel" defaultValue={s.channel ? `@${s.channel}` : ""} dir="ltr" placeholder="@nassajisport" />
          </Field>
          <Field label="هر چند وقت بررسی شود">
            <select name="every" defaultValue={String(s.every)}>
              <option value="15">هر ۱۵ دقیقه</option>
              <option value="30">هر ۳۰ دقیقه</option>
              <option value="60">هر ۱ ساعت</option>
            </select>
          </Field>
          <SubmitButton>ذخیره</SubmitButton>
        </form>

        <div className="a-card">
          <h2>وضعیت</h2>
          <p>
            توکن ربات: {token ? <span className="a-tag is-ok">تنظیم شده</span> : <span className="a-tag">تنظیم نشده</span>}
          </p>
          {s.lastSync && (
            <p className="a-hint">
              آخرین بررسی: {faDate(s.lastSync)} ساعت {isoToJalaliParts(s.lastSync).time}
              {s.lastError ? ` — خطا: ${s.lastError}` : " — موفق"}
            </p>
          )}
          {s.lastSeen && !s.lastError && <p className="a-hint">{seenText(s.lastSeen.posts, s.lastSeen.withoutMark, s.lastSeen.otherChats)}</p>}
          <p className="a-hint">
            پست‌های <b>#ترکیب</b> (عکس برگهٔ پیش از بازی یا نام بازیکنان در متن) خوانده و گزارش بازی خودکار منتشر می‌شود. پست‌های <b>#گزارش_متنی</b> روز بازی، هر کدام یک خط به «گزارش متنی» زیر گزارش همان بازی اضافه می‌کنند (ویرایش پست، خطش را هم عوض می‌کند).
            روز بازی نساجی کانال هر چند دقیقه بررسی می‌شود.
            {s.lastSheet &&
              ` آخرین #ترکیب: ${faDate(s.lastSheet.at)} ساعت ${isoToJalaliParts(s.lastSheet.at).time} — ${s.lastSheet.error ? `خوانده نشد: ${s.lastSheet.error}` : s.lastSheet.teams}`}
            {s.lastSheet && !s.lastSheet.error && (
              <>
                {" "}
                <Link href="/admin/match-reports/">بررسی در گزارش بازی‌ها</Link>
              </>
            )}
          </p>
          <p className="a-hint">ربات فقط پست‌هایی را می‌بیند که بعد از ادمین شدنش در کانال منتشر شده‌اند.</p>
          <div className="a-row">
            <form action={testConnection}>
              <SubmitButton className="a-btn" pendingText="در حال اتصال…">
                تست اتصال
              </SubmitButton>
            </form>
            <form action={checkNow}>
              <SubmitButton className="a-btn a-btn-primary" pendingText="در حال خواندن کانال…">
                بررسی همین الان
              </SubmitButton>
            </form>
          </div>
        </div>
      </div>

      <PastPosts />

      <section className="a-card">
        <h2>خبرهای ساخته‌شده از کانال</h2>
        {cleaned.posts.length > 0 && (
          <details>
            <summary>عکس‌های تکراری {faNum(cleaned.posts.length)} خبر قبلی حذف شد</summary>
            <ul className="a-list">
              {cleaned.posts.map((p) => (
                <li key={p.id}>
                  <Link href={`/admin/posts/${p.id}/`}>{p.title}</Link>
                  <span className="muted">{faNum(p.removed.length)} عکس تکراری</span>
                </li>
              ))}
            </ul>
          </details>
        )}
        {s.log.length === 0 ? (
          <p className="muted">هنوز خبری از کانال ساخته نشده.</p>
        ) : (
          <ul className="a-list">
            {s.log.map((l, i) => (
              <li key={i}>
                <Link href={`/admin/posts/${l.postId}/`}>{l.title}</Link>
                <span className="muted">
                  {l.action === "created" ? "ساخته شد" : "به‌روز شد"} · {faDate(l.at)} {isoToJalaliParts(l.at).time}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

/** One of the two searches, with its own dates: the last ones used, else the last six months. */
function PastSearch({ kind, title, hint, button }: { kind: PastKind; title: string; hint: string; button: string }) {
  const b = backfillState();
  const mine = b.kind === kind && b.from && b.to;
  const now = new Date();
  const half = new Date(now);
  half.setMonth(half.getMonth() - 6);
  const day = (iso: string) => isoToJalaliParts(iso).date;
  return (
    <form action={previewPast} className="a-past-box">
      <h3>{title}</h3>
      <p className="a-hint">{hint}</p>
      <input type="hidden" name="kind" value={kind} />
      <div className="a-grid-fields">
        <Field label="از تاریخ" hint="شمسی">
          <input name="from" defaultValue={day(mine ? b.from! : half.toISOString())} dir="ltr" placeholder="1405/01/01" required />
        </Field>
        <Field label="تا تاریخ" hint="شمسی">
          <input name="to" defaultValue={day(mine ? b.to! : now.toISOString())} dir="ltr" placeholder="1405/06/31" required />
        </Field>
      </div>
      <SubmitButton className="a-btn" pendingText="شروع…">
        {button}
      </SubmitButton>
    </form>
  );
}

/** First import: past channel posts in a date range, previewed and then made in the background. */
function PastPosts() {
  const b = backfillState();
  const running = backfillRunning();
  const searching = running && b.status === "searching";
  const what = b.kind === "midnight" ? "🎱" : b.kind === "news" ? "✅" : "✅ یا 🎱";
  const pending = b.items.filter((i) => !i.postId).length;
  const made = b.items.filter((i) => i.postId).length;
  const existed = b.items.filter((i) => i.existed).length;
  const failed = b.items.filter((i) => i.error).length;
  return (
    <section className="a-card" id="past">
      {running && <AutoRefresh every={3} />}
      <h2>خواندن پست‌های قبلی کانال</h2>
      <p className="a-hint">
        ربات فقط پست‌های تازه را می‌بیند. برای پست‌هایی که قبلاً در کانال منتشر شده‌اند، بازه‌ی تاریخ را بدهید (هر چقدر قدیمی باشد) و جست‌وجوی ✅ یا 🎱 را بزنید: سایت
        صفحه‌ی عمومی کانال (t.me/s/…) را می‌خواند و پست‌های آن بازه را فهرست می‌کند. اول فهرست را ببینید، بعد «ساخت خبرها» را بزنید؛ خبرها با تاریخ اصلی پستشان ساخته می‌شوند و پستی که قبلاً خبر شده تکراری
        نمی‌شود. کانال باید عمومی باشد.
      </p>
      <div className="a-past-search">
        <PastSearch kind="news" title="✅ خبرها" hint="پست‌هایی که با ✅ شروع می‌شوند؛ به بخش اخبار می‌روند." button="جست‌وجوی ✅" />
        <PastSearch kind="midnight" title="🎱 روایات نیمه شب" hint="پست‌های 🎱؛ به بخش «روایات نیمه شب» می‌روند." button="جست‌وجوی 🎱" />
      </div>
      {searching && (
        <p className="a-flash">
          در حال گشتن در کانال… {faNum(b.scanned ?? 0)} پست بررسی شد، {faNum(b.items.length)} پست پیدا شد (چند دقیقه طول می‌کشد؛ این صفحه خودش به‌روز می‌شود)
        </p>
      )}
      {!running && b.status === "searching" && <p className="a-flash is-error">گشتن در کانال نیمه‌کاره ماند (سایت دوباره راه‌اندازی شد). دوباره دکمه را بزنید.</p>}
      {b.error && <p className="a-flash is-error">{b.error}</p>}

      {b.items.length > 0 && (
        <>
          <p className="a-section-gap">
            {faNum(b.scanned ?? 0)} پست بررسی شد؛ <b>{faNum(b.items.length)}</b> پست با {what} از {faDate(b.from!)} تا {faDate(b.to!)}
            {made ? ` · ${faNum(made)} خبر شده` : ""}
            {failed ? ` · ${faNum(failed)} خطا` : ""}
          </p>
          {running && !searching && (
            <p className="a-flash">
              در حال ساخت خبرها… {faNum(made - existed)} از {faNum(b.items.filter((i) => !i.skip && !i.existed).length)} (این صفحه خودش به‌روز می‌شود؛ می‌توانید ببندیدش، کار ادامه دارد)
            </p>
          )}
          {!running && b.status === "done" && (
            <p className="a-flash">
              تمام شد: {faNum(made - existed)} خبر تازه ساخته شد{existed ? `؛ ${faNum(existed)} پست از قبل خبر شده بود` : ""}
              {failed ? `؛ ${faNum(failed)} پست خطا داشت (روی «خطا» نگه دارید تا علتش را ببینید)` : ""}.
            </p>
          )}
          <form action={runPast} id="past-form">
            {!running && pending > 0 && (
              <div className="a-past-bar">
                <CheckAll form="past-form" name="ids" />
                <select name="mode" defaultValue="publish" aria-label="انتشار یا پیش‌نویس">
                  <option value="publish">تیک‌خورده‌ها مستقیم منتشر شوند</option>
                  <option value="draft">تیک‌خورده‌ها پیش‌نویس بمانند (برای مرور قبل از انتشار)</option>
                </select>
                <SubmitButton pendingText="شروع…">ساخت خبرهای انتخاب‌شده</SubmitButton>
              </div>
            )}
            <div className="a-table-wrap">
              <table className="a-table">
                <thead>
                  <tr>
                    <th aria-label="انتخاب" />
                    <th>تاریخ</th>
                    <th>تیتر</th>
                    <th>رسانه</th>
                    <th>وضعیت</th>
                  </tr>
                </thead>
                <tbody>
                  {b.items.map((i) => (
                    <tr key={i.id} className={i.skip && !i.postId ? "is-muted" : ""}>
                      <td>
                        {!i.postId && (
                          <input
                            type="checkbox"
                            name="ids"
                            value={i.id}
                            // Ticked unless left out of an earlier run.
                            defaultChecked={!i.skip}
                            disabled={running}
                            aria-label={`انتخاب «${i.title}»`}
                          />
                        )}
                      </td>
                      <td className="muted a-nowrap">{faDate(i.date)}</td>
                      <td>{i.title}</td>
                      <td className="muted a-nowrap">
                        {i.photos.length ? `${faNum(i.photos.length)} عکس` : "بدون عکس (کاور)"}
                        {i.videos.length ? ` · ${faNum(i.videos.length)} ویدیو` : ""}
                      </td>
                      <td className="a-nowrap">
                        {i.postId ? (
                          <Link href={`/admin/posts/${i.postId}/`} className="a-tag is-ok">
                            {i.existed ? "از قبل خبر شده" : "خبر شد"}
                          </Link>
                        ) : i.error ? (
                          <span className="a-tag is-warn" title={i.error}>
                            خطا
                          </span>
                        ) : i.moveId && !running ? (
                          <span className="a-tag">خبر شده؛ به «روایات نیمه شب» می‌رود</span>
                        ) : running && !searching && !i.skip ? (
                          <span className="a-tag">در صف</span>
                        ) : i.skip && b.status !== "preview" ? (
                          <span className="a-tag">انتخاب نشد</span>
                        ) : (
                          <span className="a-tag">آماده</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </form>
        </>
      )}
      {b.status === "preview" && b.items.length === 0 && b.from && <p className="muted">در این بازه پستی با {what} پیدا نشد.</p>}
    </section>
  );
}
