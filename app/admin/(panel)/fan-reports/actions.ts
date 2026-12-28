"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { flushReportNotices } from "@/lib/fan-report-notice";
import { publishFanReport, saveReport, tellFan } from "@/lib/fan-publish";
import { getFanReports, removePendingFiles, saveFanReports, type FanReport } from "@/lib/fan-reports";
import { str, withError } from "@/lib/form";
import { addRecipient, cleanUsername, getRecipients, patchRecipient, removeRecipient, requeueReport } from "@/lib/owner-chat";
import { pollTelegramLogin, sendTelegram, telegramLoginState } from "@/lib/telegram-login";

const BACK = "/admin/fan-reports/";

/** The report with the admin's edits from the form. */
function edited(fd: FormData): FanReport {
  const r = getFanReports().find((x) => x.id === str(fd, "id"));
  if (!r) redirect(withError(BACK, "این گزارش پیدا نشد."));
  const title = str(fd, "title").slice(0, 160) || r.title;
  const fanName = str(fd, "fanName").slice(0, 60) || r.fanName;
  const text = String(fd.get("text") ?? r.text).trim().slice(0, 20000);
  const keep = new Set(fd.getAll("photo").map(String));
  return { ...r, title, fanName, text, photos: r.photos.filter((p) => keep.has(p)), video: fd.get("video") === "on" ? r.video : undefined };
}

export async function saveEdits(fd: FormData) {
  await requireAccess("publish");
  const r = edited(fd);
  // Unticked photos are only hidden from the post; the files stay until it's published.
  const all = getFanReports().find((x) => x.id === r.id)!;
  saveReport({ ...all, title: r.title, fanName: r.fanName, text: r.text });
  redirect(`${BACK}?ok=saved#r-${r.id}`);
}

export async function publishReport(fd: FormData) {
  const me = await requireAccess("publish");
  const r = edited(fd);
  if (r.status === "published") redirect(withError(BACK, "این گزارش قبلاً منتشر شده است."));
  if (!r.text && !r.photos.length && !r.video) redirect(withError(`${BACK}#r-${r.id}`, "برای انتشار دست‌کم متن یا یک عکس لازم است."));

  await publishFanReport(r, { by: me.username });
  redirect(`${BACK}?ok=${encodeURIComponent("گزارش منتشر شد. برای ویرایش بیشتر از «ویرایش خبر» استفاده کنید.")}`);
}

export async function rejectReport(fd: FormData) {
  const me = await requireAccess("publish");
  const r = getFanReports().find((x) => x.id === str(fd, "id"));
  if (!r || r.status !== "pending") redirect(BACK);
  const note = str(fd, "note").slice(0, 200) || undefined;
  saveReport({ ...r, status: "rejected", note, reviewedAt: new Date().toISOString(), reviewedBy: me.username });
  removePendingFiles(r.id);
  await tellFan(r.fanId, `گزارش شما «${r.title}» این بار منتشر نشد${note ? `؛ علت: ${note}` : "."}\nاز ارسال گزارش ممنونیم؛ منتظر گزارش‌های بعدی شما هستیم.`);
  redirect(`${BACK}?ok=${encodeURIComponent("گزارش رد شد.")}`);
}

export async function deleteReport(fd: FormData) {
  await requireAccess("publish");
  const id = str(fd, "id");
  removePendingFiles(id);
  saveFanReports(getFanReports().filter((x) => x.id !== id));
  redirect(`${BACK}?ok=deleted`);
}

/** One form per report; the button pressed says what to do. */
export async function reviewReport(fd: FormData) {
  const act = str(fd, "do");
  if (act === "publish") return publishReport(fd);
  if (act === "reject") return rejectReport(fd);
  if (act === "resend") {
    await requireAccess("publish");
    requeueReport(str(fd, "id"));
    void flushReportNotices();
    redirect(`${BACK}?ok=${encodeURIComponent("در حال ارسال به تلگرام است؛ برای ویدیو چند دقیقه صبر کنید.")}`);
  }
  if (act === "delete") return deleteReport(fd);
  return saveEdits(fd);
}

/** Admins: reads the bot now, links whoever wrote to it, and sends each linked person a test message. */
export async function checkRecipients() {
  await requireAccess("settings");
  await pollTelegramLogin(true);
  const linked = getRecipients().filter((p) => p.chatId);
  if (!linked.length) redirect(withError(BACK, telegramLoginState().lastError || "هنوز پیامی از این حساب‌ها به ربات نرسیده است. اول در ربات Start را بزنید و دوباره امتحان کنید."));
  const sent: string[] = [];
  const failed: string[] = [];
  for (const p of linked) {
    try {
      await sendTelegram(p.chatId!, "🔔 پیام آزمایشی: خبر گزارش‌های «خبرنگار هوادار» به همین‌جا می‌رسد.");
      sent.push(p.username);
    } catch (e) {
      failed.push(`${p.username}: ${(e as Error).message}`);
    }
  }
  await flushReportNotices();
  if (failed.length) redirect(withError(BACK, `پیام آزمایشی نرسید به ${failed.join(" · ")}`));
  redirect(`${BACK}?ok=${encodeURIComponent(`پیام آزمایشی فرستاده شد به: ${sent.join("، ")}`)}`);
}

export async function addRecipientAction(fd: FormData) {
  await requireAccess("settings");
  const username = cleanUsername(str(fd, "username"));
  if (!username) redirect(withError(BACK, "آیدی تلگرام درست نیست؛ مثل ‎@example بنویسید."));
  addRecipient(username);
  redirect(`${BACK}?ok=saved`);
}

export async function roomAsksAction(fd: FormData) {
  await requireAccess("settings");
  patchRecipient(str(fd, "username"), { rooms: str(fd, "to") === "on" });
  redirect(`${BACK}?ok=saved`);
}

export async function removeRecipientAction(fd: FormData) {
  await requireAccess("settings");
  removeRecipient(str(fd, "username"));
  redirect(`${BACK}?ok=saved`);
}
