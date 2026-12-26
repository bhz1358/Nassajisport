import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Flash, PageHead } from "../../ui";
import { CheckAll, SubmitButton } from "../../ui-client";
import { requireAccess } from "@/lib/auth";
import { deleteMessages, getWallMessages, likeCounts, saveWallMessages } from "@/lib/fan-wall";
import { MAX_MESSAGE, messageLength, tidyMessage, warningsOf, type WallMessage } from "@/lib/fan-wall-rules";
import { str, withError } from "@/lib/form";
import { faDate, faNum, faTime } from "@/lib/format";
import { getSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "پیام به تیم" };
const BACK = "/admin/messages/";
const TABS = [
  { id: "pending", label: "در انتظار تأیید" },
  { id: "published", label: "منتشرشده" },
  { id: "rejected", label: "ردشده" },
] as const;

/** The ticked messages, or the one whose own button was pressed («star:<id>»). */
async function review(fd: FormData) {
  "use server";
  const me = await requireAccess("publish");
  const [act, one] = str(fd, "act").split(":");
  const tab = TABS.find((t) => t.id === str(fd, "tab"))?.id ?? "pending";
  const ids = one ? [one] : fd.getAll("ids").map(String);
  if (!ids.length) redirect(withError(`${BACK}?tab=${tab}`, "هیچ پیامی تیک نخورده است."));
  const set = (patch: (m: WallMessage) => Partial<WallMessage>) => saveWallMessages(getWallMessages().map((m) => (ids.includes(m.id) ? { ...m, ...patch(m) } : m)));
  const seen = { reviewedAt: new Date().toISOString(), reviewedBy: me.username };
  if (act === "publish") set(() => ({ status: "published", ...seen }));
  if (act === "reject") set(() => ({ status: "rejected", star: undefined, ...seen }));
  if (act === "star") set((m) => ({ star: m.star ? undefined : true }));
  if (act === "edit" && one) {
    const text = tidyMessage(str(fd, `text-${one}`));
    const n = messageLength(text);
    if (n < 3 || n > MAX_MESSAGE) redirect(withError(`${BACK}?tab=${tab}`, `متن پیام باید بین ۳ تا ${faNum(MAX_MESSAGE)} حرف باشد (الان ${faNum(n)} حرف است).`));
    set(() => ({ text }));
  }
  if (act === "delete") deleteMessages(ids);
  redirect(`${BACK}?tab=${tab}&ok=saved`);
}

export default async function MessagesAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("publish");
  const sp = await searchParams;
  const tab = TABS.find((t) => t.id === sp.tab)?.id ?? "pending";
  const all = getWallMessages();
  const list = all.filter((m) => m.status === tab).slice(0, 300);
  const likes = likeCounts();
  return (
    <>
      <PageHead title="پیام به تیم">
        <Link className="a-btn" href="/messages/" target="_blank">دیدن صفحه ↗</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <div className="a-card">
        <p className="a-hint">
          {getSettings().messagesDirect
            ? "تأیید شما خاموش است: پیام‌ها مستقیم منتشر می‌شوند و فقط پیام‌های دارای لینک، شماره یا آیدی منتظر تأیید می‌مانند."
            : "هر پیام بعد از تأیید شما منتشر می‌شود."}{" "}
          فحش، توهین و کلمات جنسی خودکار رد می‌شود و به اینجا نمی‌رسد. روشن یا خاموش کردن تأیید در <Link href="/admin/settings/#messages">تنظیمات</Link> است.
        </p>
        <div className="a-row" style={{ gap: 8, flexWrap: "wrap" }}>
          {TABS.map((t) => (
            <Link key={t.id} href={`${BACK}?tab=${t.id}`} className={`a-btn a-btn-small${tab === t.id ? " a-btn-primary" : ""}`}>
              {t.label} ({faNum(all.filter((m) => m.status === t.id).length)})
            </Link>
          ))}
        </div>
      </div>
      {!list.length ? (
        <p className="a-card a-hint">پیامی در این بخش نیست.</p>
      ) : (
        <form action={review} id="wall-form" className="a-card">
          <input type="hidden" name="tab" value={tab} />
          <div className="a-past-bar">
            <CheckAll form="wall-form" name="ids" />
            {tab !== "published" && <SubmitButton name="act" value="publish" className="a-btn a-btn-small a-btn-primary">انتشار تیک‌خورده‌ها</SubmitButton>}
            {tab !== "rejected" && <SubmitButton name="act" value="reject" className="a-btn a-btn-small">رد تیک‌خورده‌ها</SubmitButton>}
            <SubmitButton name="act" value="delete" className="a-btn a-btn-small a-btn-danger" confirm="پیام‌های تیک‌خورده برای همیشه حذف شوند؟">حذف تیک‌خورده‌ها</SubmitButton>
          </div>
          <div className="a-table-wrap">
            <table className="a-table">
              <thead>
                <tr><th aria-label="انتخاب" /><th>پیام</th><th>گیرنده</th><th>فرستنده</th><th>تاریخ</th><th>❤️</th><th aria-label="کارها" /></tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id}>
                    <td><input type="checkbox" name="ids" value={m.id} aria-label={`انتخاب پیام ${m.name}`} /></td>
                    <td style={{ minWidth: 240 }}>
                      {m.text} {warningsOf(m.text).map((w) => <span key={w} className="a-tag is-warn">{w}</span>)}
                      <details>
                        <summary className="a-hint">ویرایش</summary>
                        <textarea name={`text-${m.id}`} defaultValue={m.text} rows={3} aria-label={`متن پیام ${m.name}`} style={{ width: "100%" }} />
                        <SubmitButton name="act" value={`edit:${m.id}`} className="a-btn a-btn-small a-btn-primary">ذخیرهٔ متن</SubmitButton>
                      </details>
                    </td>
                    <td>{m.to === "team" ? "تیم" : m.to === "coach" ? "سرمربی" : m.toName ?? m.to}</td>
                    <td className="a-nowrap">{m.name}{m.city ? `، ${m.city}` : ""}</td>
                    <td className="muted a-nowrap">{faDate(m.at)} {faTime(m.at)}</td>
                    <td>{faNum(likes[m.id] ?? 0)}</td>
                    <td className="a-nowrap">
                      {tab === "published" && (
                        <SubmitButton name="act" value={`star:${m.id}`} className={`a-btn a-btn-small${m.star ? " a-btn-primary" : ""}`}>{m.star ? "★ برگزیده" : "☆ برگزیدن"}</SubmitButton>
                      )}{" "}
                      <SubmitButton name="act" value={`delete:${m.id}`} className="a-btn a-btn-small a-btn-danger" confirm="این پیام برای همیشه حذف شود؟">حذف</SubmitButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </form>
      )}
    </>
  );
}
