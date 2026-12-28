import type { Metadata } from "next";
import Link from "next/link";
import { requireAccess } from "@/lib/auth";
import { getAllPosts } from "@/lib/content";
import { getFanReports, type FanReport } from "@/lib/fan-reports";
import { getFans } from "@/lib/fans";
import { faDate, faNum, faTime } from "@/lib/format";
import { getRecipients, wantsRooms } from "@/lib/owner-chat";
import { can } from "@/lib/roles";
import { hasTelegramLogin, telegramLoginState } from "@/lib/telegram-login";
import { Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { addRecipientAction, checkRecipients, removeRecipientAction, reviewReport, roomAsksAction } from "./actions";

export const metadata: Metadata = { title: "خبرنگار هوادار" };
export const dynamic = "force-dynamic";

const TABS = [
  { id: "pending", label: "در انتظار بررسی" },
  { id: "published", label: "منتشرشده" },
  { id: "rejected", label: "ردشده" },
] as const;

export default async function FanReportsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const me = await requireAccess("publish");
  const showPhones = can(me.role, "users");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.tab)?.id ?? "pending";
  const all = getFanReports();
  const list = all.filter((r) => r.status === tab);
  const fans = new Map(getFans().map((f) => [f.id, f]));
  const posts = new Map(getAllPosts().map((p) => [p.id, p]));
  return (
    <>
      <PageHead title="خبرنگار هوادار">
        <Link className="a-btn" href="/fan-reporter/" target="_blank">
          صفحهٔ ارسال هواداران ↗
        </Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <p className="a-hint">
        عکس، ویدیو و گزارش‌هایی که هواداران از صفحهٔ «خبرنگار هوادار» فرستاده‌اند. تا شما منتشر نکنید در سایت دیده نمی‌شوند. قبل از انتشار می‌توانید
        عنوان، متن و نام خبرنگار را ویرایش کنید و عکس‌هایی را که نمی‌خواهید بردارید. با «انتشار» یک خبر با نام هوادار در دستهٔ «خبرنگار هوادار» ساخته
        می‌شود و بعد از آن هم مثل هر خبر دیگری از «ویرایش خبر» قابل تغییر است. به هوادار در بله یا تلگرام خبر داده می‌شود.
      </p>
      {can(me.role, "settings") && <Recipients />}
      <nav className="a-tabs">
        {TABS.map((t) => (
          <Link key={t.id} href={`?tab=${t.id}`} className={t.id === tab ? "is-active" : ""}>
            {t.label} ({faNum(all.filter((r) => r.status === t.id).length)})
          </Link>
        ))}
      </nav>
      {!list.length && <p className="a-empty">گزارشی در این بخش نیست.</p>}
      {list.map((r) => (
        <Report key={r.id} r={r} phone={showPhones ? fans.get(r.fanId)?.phone : undefined} fullName={fanFull(fans.get(r.fanId))} post={r.postId ? posts.get(r.postId) : undefined} />
      ))}
    </>
  );
}

/** Who gets a Telegram message about each new report, and whether their chat is linked. */
function Recipients() {
  const people = getRecipients();
  const bot = telegramLoginState().botUsername;
  return (
    <div className="a-card">
      <strong>خبر دادن گزارش تازه در تلگرام</strong>
      <p className="a-hint">
        هر گزارش تازه با مشخصات فرستنده (نام و شمارهٔ موبایل) برای این حساب‌ها فرستاده می‌شود؛ فقط افراد مورد اعتماد را اضافه کنید. هر نفر باید یک بار با حساب
        خودش در ربات{" "}
        {bot ? (
          <a href={`https://t.me/${bot}`} target="_blank" rel="noreferrer" dir="ltr">
            @{bot}
          </a>
        ) : (
          "ورود تلگرام"
        )}{" "}
        دکمهٔ Start را بزند یا «سلام» بفرستد. بعد از مشخصات، خود گزارش (عکس، ویدیو و متن) هم آمادهٔ انتشار می‌آید: اگر آن را به کانال فوروارد کنید، در سایت در دستهٔ
        «خبرنگار هوادار» منتشر می‌شود.
      </p>
      {!hasTelegramLogin() && <p className="a-hint">توکن ربات تلگرام روی سرور تنظیم نشده است (TELEGRAM_LOGIN_BOT_TOKEN در /etc/nassaji.env).</p>}
      {people.map((p) => (
        <div key={p.username} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10, margin: "8px 0" }}>
        <form action={removeRecipientAction} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 10 }}>
          <input type="hidden" name="username" value={p.username} />
          <span dir="ltr">@{p.username}</span>
          <span className="a-muted">
            {p.chatId ? "✅ وصل است" : "⏳ هنوز به ربات پیام نداده"}
            {p.queue.length > 0 && ` · ${faNum(p.queue.length)} پیام در صف`}
            {p.lastError && ` · آخرین خطا: ${p.lastError}`}
          </span>
          <SubmitButton className="a-btn a-btn-small" confirm={`@${p.username} از گیرنده‌ها حذف شود؟`}>
            حذف
          </SubmitButton>
        </form>
        <form action={roomAsksAction}>
          <input type="hidden" name="username" value={p.username} />
          <input type="hidden" name="to" value={wantsRooms(p) ? "off" : "on"} />
          <SubmitButton className="a-btn a-btn-small">{wantsRooms(p) ? "🎙 درخواست‌های اتاق را هم می‌گیرد (خاموش کردن)" : "درخواست‌های اتاق را هم بگیرد"}</SubmitButton>
        </form>
        </div>
      ))}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 12 }}>
        <form action={addRecipientAction} style={{ display: "flex", gap: 8 }}>
          <input name="username" dir="ltr" placeholder="@username" aria-label="آیدی تلگرام" maxLength={60} required />
          <SubmitButton className="a-btn a-btn-small">افزودن</SubmitButton>
        </form>
        {hasTelegramLogin() && (
          <form action={checkRecipients}>
            <SubmitButton className="a-btn a-btn-small">بررسی و ارسال پیام آزمایشی</SubmitButton>
          </form>
        )}
      </div>
    </div>
  );
}

const fanFull = (f?: { firstName?: string; lastName?: string }) => (f ? `${f.firstName ?? ""} ${f.lastName ?? ""}`.trim() : "");

function Report({ r, phone, fullName, post }: { r: FanReport; phone?: string; fullName: string; post?: { id: number; path: string } }) {
  const pending = r.status === "pending";
  return (
    <form action={reviewReport} className="a-card a-fanreport" id={`r-${r.id}`}>
      <input type="hidden" name="id" value={r.id} />
      <div className="a-fanreport-head">
        <strong>{r.fanName}</strong>
        <span className="a-muted">
          {fullName && `${fullName} · `}
          {phone && (
            <>
              <span dir="ltr">{phone}</span> ·{" "}
            </>
          )}
          {faDate(r.at)} ساعت {faTime(r.at)}
        </span>
      </div>
      {pending ? (
        <>
          <label className="a-field">
            <span className="a-label">عنوان</span>
            <input name="title" defaultValue={r.title} maxLength={160} required />
          </label>
          <label className="a-field">
            <span className="a-label">نام خبرنگار (کنار خبر)</span>
            <input name="fanName" defaultValue={r.fanName} maxLength={60} required />
          </label>
          <label className="a-field">
            <span className="a-label">متن گزارش</span>
            <textarea name="text" defaultValue={r.text} rows={7} />
            <span className="a-hint">پاراگراف‌ها را با یک خط خالی جدا کنید.</span>
          </label>
          {r.photos.length > 0 && (
            <div className="a-fanreport-media">
              {r.photos.map((p, i) => (
                <label key={p} className="a-fanreport-photo">
                  <a href={p} target="_blank" rel="noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt={`عکس ${i + 1}`} loading="lazy" />
                  </a>
                  <span>
                    <input type="checkbox" name="photo" value={p} defaultChecked /> منتشر شود {i === 0 && "(کاور خبر)"}
                  </span>
                </label>
              ))}
            </div>
          )}
          {r.video && (
            <div className="a-fanreport-video">
              <video src={r.video} controls playsInline preload="metadata" />
              <label>
                <input type="checkbox" name="video" defaultChecked /> ویدیو منتشر شود
              </label>
            </div>
          )}
          <div className="a-fanreport-actions">
            <SubmitButton name="do" value="publish" pendingText="در حال انتشار…" confirm="این گزارش با نام هوادار منتشر شود؟">
              ✅ انتشار
            </SubmitButton>
            <SubmitButton name="do" value="save" className="a-btn">
              ذخیرهٔ ویرایش
            </SubmitButton>
            {hasTelegramLogin() && (
              <SubmitButton name="do" value="resend" className="a-btn">
                ارسال دوباره به تلگرام
              </SubmitButton>
            )}
            <input name="note" placeholder="علت رد (به هوادار گفته می‌شود؛ دلخواه)" maxLength={200} className="a-fanreport-note" />
            <SubmitButton name="do" value="reject" className="a-btn a-btn-danger" confirm="این گزارش رد شود؟ عکس‌ها و ویدیوی آن پاک می‌شود.">
              رد
            </SubmitButton>
          </div>
        </>
      ) : (
        <>
          <h3>{r.title}</h3>
          {r.note && <p className="a-muted">علت رد: {r.note}</p>}
          <p className="a-muted">
            {r.status === "published" ? "منتشر شد" : "رد شد"} {r.reviewedAt && `در ${faDate(r.reviewedAt)}`} {r.reviewedBy && `توسط ${r.reviewedBy}`}
          </p>
          <div className="a-fanreport-actions">
            {post && (
              <>
                <Link className="a-btn a-btn-primary" href={`/admin/posts/${post.id}/`}>
                  ویرایش خبر
                </Link>
                <Link className="a-btn" href={post.path} target="_blank">
                  دیدن در سایت ↗
                </Link>
              </>
            )}
            <SubmitButton name="do" value="delete" className="a-btn a-btn-danger" confirm="از این فهرست پاک شود؟ (خبر منتشرشده سر جایش می‌ماند)">
              حذف از فهرست
            </SubmitButton>
          </div>
        </>
      )}
    </form>
  );
}
