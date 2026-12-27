import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { requireAccess } from "@/lib/auth";
import { baleBotInfo, baleState, hasBaleToken } from "@/lib/bale-login";
import { getFans, saveFans } from "@/lib/fans";
import { removeAvatar } from "@/lib/fan-avatar";
import { reminderState, runReminders } from "@/lib/reminders";
import { writeStore } from "@/lib/store";
import { fanReach } from "@/lib/fans";
import { hasTelegramLogin, telegramLoginBotInfo, telegramLoginState, telegramLoginUsable } from "@/lib/telegram-login";
import { normalizePhone } from "@/lib/predict-score";
import { hasSmsKey, saveSms, smsByPanel, smsByPattern, smsState, startSmsLogin } from "@/lib/sms-login";
import { str, withError } from "@/lib/form";
import { faDate, faNum } from "@/lib/format";
import { getLeague } from "@/lib/league";
import { contestWeek, getPredictions, seasonTable, weekTable } from "@/lib/predictions";

export const metadata: Metadata = { title: "مسابقهٔ پیش‌بینی" };
const BACK = "/admin/predict/";

async function testBale() {
  "use server";
  await requireAccess("users");
  let msg = "";
  try {
    const me = await baleBotInfo();
    msg = `اتصال برقرار است؛ بازو: @${me.username}${me.name ? ` (${me.name})` : ""}`;
  } catch (e) {
    redirect(withError(BACK, (e as Error).message));
  }
  redirect(`${BACK}?ok=${encodeURIComponent(msg)}`);
}

async function testTelegram() {
  "use server";
  await requireAccess("users");
  let msg = "";
  try {
    const me = await telegramLoginBotInfo();
    msg = `اتصال برقرار است؛ ربات تلگرام: @${me.username}${me.name ? ` (${me.name})` : ""}`;
  } catch (e) {
    redirect(withError(BACK, (e as Error).message));
  }
  redirect(`${BACK}?ok=${encodeURIComponent(msg)}`);
}

async function saveSmsSettings(fd: FormData) {
  "use server";
  await requireAccess("users");
  const limit = Number(str(fd, "limit"));
  if (!Number.isInteger(limit) || limit < 1 || limit > 100_000) redirect(withError(BACK, "سقف پیامک روزانه باید عددی بین ۱ تا ۱۰۰۰۰۰ باشد."));
  saveSms({ enabled: fd.get("enabled") === "on", limit });
  redirect(`${BACK}?ok=saved`);
}

async function testSms(fd: FormData) {
  "use server";
  await requireAccess("users");
  const phone = normalizePhone(str(fd, "phone"));
  if (!phone) redirect(withError(BACK, "شمارهٔ موبایل درست نیست."));
  const r = await startSmsLogin(phone);
  if (!r.ok) redirect(withError(BACK, r.why === "failed" ? `پیامک فرستاده نشد: ${r.text}` : r.why === "wait" ? `${r.wait} ثانیهٔ دیگر دوباره امتحان کنید.` : "سقف پیامک امروز (برای این شماره یا کل سایت) پر شده است."));
  redirect(`${BACK}?ok=${encodeURIComponent("ملی پیامک ارسال را پذیرفت؛ گوشی را ببینید.")}`);
}

async function toggleBlock(fd: FormData) {
  "use server";
  await requireAccess("users");
  const id = str(fd, "id");
  saveFans(getFans().map((f) => (f.id === id ? { ...f, blocked: !f.blocked } : f)));
  redirect(`${BACK}?ok=saved#fans`);
}

async function setReminders(fd: FormData) {
  "use server";
  await requireAccess("users");
  writeStore("reminders", { ...reminderState(), enabled: fd.get("enabled") === "on" });
  redirect(`${BACK}?ok=saved#reminders`);
}

async function runNow() {
  "use server";
  await requireAccess("users");
  const n = await runReminders();
  redirect(`${BACK}?ok=${encodeURIComponent(n ? `${n} پیام فرستاده شد.` : "الان پیامی برای فرستادن نبود (یادآوری‌ها خودکار هر ۵ دقیقه بررسی می‌شوند).")}#reminders`);
}

async function clearAvatar(fd: FormData) {
  "use server";
  await requireAccess("users");
  removeAvatar(str(fd, "id"));
  redirect(`${BACK}?ok=${encodeURIComponent("عکس حذف شد.")}#fans`);
}

export default async function PredictAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("users");
  const sp = await searchParams;
  const fans = getFans();
  const byId = new Map(fans.map((f) => [f.id, f]));
  const preds = getPredictions();
  const counts = new Map<string, number>();
  for (const p of preds) counts.set(p.fanId, (counts.get(p.fanId) ?? 0) + 1);
  const week = Number(sp.week) || contestWeek(getLeague().fixtures);
  const bale = baleState();
  const token = hasBaleToken();
  const rem = reminderState();
  const reachable = fans.filter((f) => fanReach(f) && f.remind !== false && !f.blocked).length;
  const sms = smsState();
  const tg = telegramLoginState();
  const tgToken = hasTelegramLogin();
  const table = (rows: ReturnType<typeof seasonTable>) =>
    rows.length ? (
      <div className="a-table-wrap">
        <table className="a-table">
          <thead>
            <tr><th>رتبه</th><th>نام نمایشی</th><th>شماره</th><th>امتیاز</th><th>دقیق</th><th>بازی</th></tr>
          </thead>
          <tbody>
            {rows.slice(0, 20).map((r, i) => (
              <tr key={r.fanId}>
                <td>{faNum(i + 1)}</td>
                <td>{r.name}</td>
                <td dir="ltr">{byId.get(r.fanId)?.phone}</td>
                <td><b>{faNum(r.points)}</b></td>
                <td>{faNum(r.exact)}</td>
                <td>{faNum(r.played)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <p className="a-hint">هنوز امتیازی ثبت نشده است.</p>
    );

  return (
    <>
      <PageHead title="مسابقهٔ پیش‌بینی" />
      <Flash searchParams={searchParams} />
      {!token && (
        <div className="a-flash is-error">
          توکن بازوی بله روی سرور تنظیم نشده و ورود هواداران کار نمی‌کند. در فایل <code dir="ltr">/etc/nassaji.env</code> یک خط{" "}
          <code dir="ltr">BALE_BOT_TOKEN=…</code> اضافه کنید و سرویس را دوباره راه‌اندازی کنید (<code dir="ltr">sudo systemctl restart nassaji</code>). توکن را در پنل یا چت ننویسید.
        </div>
      )}
      <div className="a-grid-2">
        <div className="a-card">
          <h2>ورود با بله</h2>
          <p>
            توکن بازو: {token ? <span className="a-tag is-ok">تنظیم شده</span> : <span className="a-tag">تنظیم نشده</span>}
            {bale.botUsername && <> · بازو: <span dir="ltr">@{bale.botUsername}</span></>}
          </p>
          {bale.lastError && <p className="a-flash is-error">آخرین خطا: {bale.lastError}</p>}
          {bale.lastPoll && <p className="a-hint">آخرین بررسی پیام‌های بازو: {faDate(bale.lastPoll)}</p>}
          <form action={testBale}>
            <SubmitButton className="a-btn" pendingText="در حال تست…">تست اتصال به بله</SubmitButton>
          </form>
          <p className="a-hint">صفحهٔ مسابقه در سایت: <a href="/predict/" target="_blank">/predict/</a> — برای نمایش در منوی سایت، از بخش «منوها» یک پیوند به همین آدرس اضافه کنید.</p>
        </div>
        <div className="a-card">
          <h2>ورود با تلگرام</h2>
          <p>
            توکن ربات: {tgToken ? <span className="a-tag is-ok">تنظیم شده</span> : <span className="a-tag">تنظیم نشده</span>}
            {tg.botUsername && <> · ربات: <span dir="ltr">@{tg.botUsername}</span></>}
          </p>
          {!tgToken && (
            <p className="a-hint">
              یک ربات جدا در BotFather بسازید (نه ربات کانال) و در فایل <code dir="ltr">/etc/nassaji.env</code> خط{" "}
              <code dir="ltr">TELEGRAM_LOGIN_BOT_TOKEN=…</code> را اضافه کنید، بعد <code dir="ltr">sudo systemctl restart nassaji</code>. توکن را در پنل یا چت ننویسید.
              دکمهٔ «ورود با تلگرام» بعد از آن در صفحهٔ ورود ظاهر می‌شود.
            </p>
          )}
          {tgToken && (
            <p>
              ارتباط سرور با تلگرام:{" "}
              {telegramLoginUsable() ? <span className="a-tag is-ok">برقرار؛ دکمه در صفحهٔ ورود هست</span> : <span className="a-tag">قطع؛ دکمه مخفی است</span>}
            </p>
          )}
          {tg.lastError && <p className="a-flash is-error">آخرین خطا: {tg.lastError}</p>}
          {tgToken && !telegramLoginUsable() && (
            <p className="a-hint">
              تلگرام از سرورهای ایران معمولاً در دسترس نیست. با یک واسطه بیرون از ایران (فایل <code dir="ltr">deploy/telegram-relay-worker.js</code>) و خط{" "}
              <code dir="ltr">TELEGRAM_API=https://…</code> در <code dir="ltr">/etc/nassaji.env</code> وصل می‌شود؛ وضعیت هر ۵ دقیقه دوباره بررسی می‌شود.
            </p>
          )}
          {tg.lastPoll && <p className="a-hint">آخرین بررسی پیام‌های ربات: {faDate(tg.lastPoll)}</p>}
          {tgToken && (
            <form action={testTelegram}>
              <SubmitButton className="a-btn" pendingText="در حال تست…">تست اتصال به تلگرام</SubmitButton>
            </form>
          )}
        </div>
        <div className="a-card">
          <h2>ورود با پیامک</h2>
          <p>
            کلید ملی پیامک: {hasSmsKey() ? <span className="a-tag is-ok">تنظیم شده</span> : <span className="a-tag">تنظیم نشده</span>}
            {hasSmsKey() && <> · نوع کلید: {smsByPanel() ? "پنل پیامک" : "کنسول"} · متن: {smsByPattern() ? "پترن خودتان" : "پیامک کد یک‌بارمصرف ملی پیامک"}</>}
          </p>
          {hasSmsKey() ? (
            <>
              <p className="a-hint">پیامک‌های امروز: {faNum(sms.day.total)} از {faNum(sms.limit)}</p>
              {sms.last && (
                <p className={sms.last.ok ? "a-hint" : "a-flash is-error"}>
                  آخرین ارسال ({faDate(sms.last.at)}): {sms.last.ok ? "پذیرفته شد" : "ناموفق"}{sms.last.text ? `؛ ${sms.last.text}` : ""}
                </p>
              )}
              <form action={saveSmsSettings} className="a-row" style={{ alignItems: "center", gap: 12 }}>
                <label className="a-check"><input type="checkbox" name="enabled" defaultChecked={sms.enabled} /> دکمه در صفحهٔ ورود باشد</label>
                <label>سقف پیامک در روز <input name="limit" type="number" min={1} max={100000} defaultValue={sms.limit} style={{ width: 100 }} /></label>
                <SubmitButton className="a-btn a-btn-small">ذخیره</SubmitButton>
              </form>
              <form action={testSms} className="a-row" style={{ alignItems: "center", gap: 12, marginTop: 12 }}>
                <input name="phone" inputMode="tel" dir="ltr" placeholder="09…" aria-label="شماره برای پیامک آزمایشی" required style={{ width: 150 }} />
                <SubmitButton className="a-btn" pendingText="در حال ارسال…">ارسال پیامک آزمایشی</SubmitButton>
              </form>
            </>
          ) : (
            <p className="a-hint">
              روی سرور <code dir="ltr">bash deploy/sms-key.sh</code> را اجرا کنید و کلید را همان‌جا بدهید. کلید را در پنل یا چت ننویسید.
            </p>
          )}
        </div>
        <div className="a-card">
          <h2>آمار</h2>
          <p>هواداران ثبت‌نام‌کرده: <b>{faNum(fans.length)}</b> (بله: {faNum(fans.filter((f) => f.baleId || f.baleChat).length)} · تلگرام: {faNum(fans.filter((f) => f.tgId || f.tgChat).length)} · پیامک: {faNum(fans.filter((f) => f.sms).length)})</p>
          <p>پیش‌بینی‌های ثبت‌شده: <b>{faNum(preds.length)}</b></p>
          <p className="a-hint">شماره‌ها فقط در همین صفحه و فقط برای مدیر کل نمایش داده می‌شود (برای تماس با برندگان).</p>
        </div>
      </div>

      <section className="a-card" id="reminders">
        <h2>یادآوری‌ها (بله و تلگرام)</h2>
        <p className="a-hint">
          بازو خودکار به هوادارها پیام می‌دهد: <b>۲ ساعت پیش از</b> اولین بازی روز که پیش‌بینی نکرده‌اند (روزی یک پیام)، و <b>بعد از پایان هر هفته</b> امتیاز و رتبه‌شان را.
          هر هوادار با فرستادن «توقف» به بازو، یا از صفحهٔ پروفایلش، یادآوری‌ها را خاموش می‌کند.
        </p>
        <form action={setReminders} className="a-row" style={{ alignItems: "center", gap: 12 }}>
          <label className="a-check">
            <input type="checkbox" name="enabled" defaultChecked={rem.enabled} /> یادآوری‌ها روشن باشد
          </label>
          <SubmitButton className="a-btn a-btn-small">ذخیره</SubmitButton>
        </form>
        <p>هوادارانی که یادآوری می‌گیرند: <b>{faNum(reachable)}</b> از {faNum(fans.length)}</p>
        {rem.lastRun && <p className="a-hint">آخرین بررسی: {faDate(rem.lastRun)}</p>}
        {rem.log.length > 0 && (
          <ul className="a-hint">
            {rem.log.slice(0, 8).map((l, i) => (
              <li key={i}>{faDate(l.at)} — {l.text}</li>
            ))}
          </ul>
        )}
        <form action={runNow}>
          <SubmitButton className="a-btn" pendingText="در حال بررسی…">بررسی و ارسال همین الان</SubmitButton>
        </form>
      </section>

      <section className="a-card">
        <h2>برترین‌های هفتهٔ {week ? faNum(week) : "—"}</h2>
        <form method="get" className="a-row" style={{ marginBottom: 12 }}>
          <input name="week" defaultValue={week} inputMode="numeric" style={{ width: 90 }} />
          <button className="a-btn a-btn-small">نمایش هفته</button>
        </form>
        {week ? table(weekTable(week)) : null}
        {week ? (
          <p className="a-hint">
            کارت استوری برترین پیش‌بینی‌کنندهٔ هفته (بعد از پایان هفته خودکار برای خودش در بله یا تلگرام و یک نسخه برای شما فرستاده می‌شود):{" "}
            <a href={`/admin/cards/?type=predict&week=${week}`} target="_blank">نمایش</a> ·{" "}
            <a href={`/admin/cards/?type=predict&week=${week}&download=1`}>دانلود</a>
          </p>
        ) : null}
      </section>
      <section className="a-card">
        <h2>برترین‌های فصل</h2>
        {table(seasonTable())}
      </section>

      <section className="a-card" id="fans">
        <h2>هواداران ({faNum(fans.length)})</h2>
        <p>
          فهرست کامل هواداران با نام، نام خانوادگی، شماره، عکس و دانلود اکسل در{" "}
          <a href="/admin/fans/">هواداران (ثبت‌نامی‌ها)</a>.
        </p>
      </section>
    </>
  );
}
