// Tells the people chosen in the panel, in Telegram, about each new «خبرنگار هوادار» report, with the sender's
// details. Reports wait in a queue, so nothing is lost while Telegram can't be reached.

import { siteUrl } from "./bale-login";
import { getFanReports, type FanReport } from "./fan-reports";
import { getFans, type Fan } from "./fans";
import { faDate, faNum, faTime } from "./format";
import { getRecipients, patchRecipient, queueReport } from "./owner-chat";
import { hasTelegramLogin, sendTelegram } from "./telegram-login";

export function reportNotice(r: FanReport, fan: Fan | undefined, site: string): string {
  const full = `${fan?.firstName ?? ""} ${fan?.lastName ?? ""}`.trim();
  const media = [r.photos.length && `${faNum(r.photos.length)} عکس`, r.video && "۱ ویدیو"].filter(Boolean).join(" و ") || "فقط متن";
  const text = r.text.length > 700 ? `${r.text.slice(0, 700)}…` : r.text;
  return [
    "📸 گزارش تازه از خبرنگار هوادار",
    "",
    `👤 نام: ${full || r.fanName}`,
    full && r.fanName !== full && `🏷 نام نمایشی: ${r.fanName}`,
    fan?.phone && `📱 موبایل: ${fan.phone}`,
    fan?.createdAt && `🗓 عضویت: ${faDate(fan.createdAt)}`,
    `📨 تعداد گزارش‌های این هوادار: ${faNum(getFanReports().filter((x) => x.fanId === r.fanId).length)}`,
    `🕐 زمان ارسال: ${faDate(r.at)} ساعت ${faTime(r.at)}`,
    "",
    `📝 عنوان: ${r.title}`,
    `📎 پیوست: ${media}`,
    text && `\n${text}`,
    site && `\nبررسی و انتشار:\n${site}/admin/fan-reports/#r-${r.id}`,
  ]
    .filter((l) => typeof l === "string")
    .join("\n");
}

/** Sends what is waiting. One run at a time (the form and the scheduler both call it). */
export async function flushReportNotices(): Promise<void> {
  const g = globalThis as { __nsReportNotices?: boolean };
  if (g.__nsReportNotices || !hasTelegramLogin()) return;
  g.__nsReportNotices = true;
  const waiting = (username: string) => getRecipients().find((p) => p.username === username)?.queue ?? [];
  try {
    for (const { username, chatId } of getRecipients()) {
      if (!chatId) continue;
      try {
        for (let id = waiting(username)[0]; id; id = waiting(username)[0]) {
          const r = getFanReports().find((x) => x.id === id);
          // Already reviewed or deleted: nothing left to tell.
          const tell = r?.status === "pending";
          if (tell) await sendTelegram(chatId, reportNotice(r, getFans().find((f) => f.id === r.fanId), siteUrl()));
          patchRecipient(username, {
            queue: waiting(username).filter((x) => x !== id),
            lastError: undefined,
            ...(tell ? { lastSent: new Date().toISOString() } : {}),
          });
        }
      } catch (e) {
        // One person's trouble (e.g. they blocked the bot) doesn't stop the others.
        patchRecipient(username, { lastError: (e as Error).message });
      }
    }
  } finally {
    g.__nsReportNotices = false;
  }
}

/** Queues a new report and sends in the background: the fan doesn't wait for Telegram. */
export function noticeReport(id: string) {
  queueReport(id);
  void flushReportNotices();
}
