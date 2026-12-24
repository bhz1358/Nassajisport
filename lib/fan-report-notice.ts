// Tells the people chosen in the panel, in Telegram, about each new «خبرنگار هوادار» report, with the sender's
// details, then the report itself (photos, video, text) ready to be forwarded to the channel, from
// where it becomes a post of the site (lib/telegram-sync.ts). Reports wait in a queue, so nothing is lost while Telegram can't be reached.

import fs from "node:fs";
import path from "node:path";
import { siteUrl } from "./bale-login";
import { channelText } from "./fan-channel.ts";
import { getFanReports, pendingDir, saveFanReports, type FanReport } from "./fan-reports";
import { getFans, type Fan } from "./fans";
import { faDate, faNum, faTime } from "./format";
import { getRecipients, patchRecipient, queueReport } from "./owner-chat";
import { hasTelegramLogin, sendTelegram, sendTelegramFiles, type TgFile } from "./telegram-login";

export function reportNotice(r: FanReport, fan: Fan | undefined, site: string): string {
  const full = `${fan?.firstName ?? ""} ${fan?.lastName ?? ""}`.trim();
  const media = [r.photos.length && `${faNum(r.photos.length)} عکس`, r.video && "۱ ویدیو"].filter(Boolean).join(" و ") || "فقط متن";
  return [
    "🔔 گزارش تازه از خبرنگار هوادار",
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
    "",
    "👇 پیام بعدی آمادهٔ انتشار است؛ همان را به کانال فوروارد کنید تا در سایت هم در بخش «خبرنگار هوادار» منتشر شود. (این پیام خصوصی است و شمارهٔ هوادار را دارد؛ فورواردش نکنید.)",
    site && `\nیا بررسی و انتشار در پنل:\n${site}/admin/fan-reports/#r-${r.id}`,
  ]
    .filter((l) => typeof l === "string")
    .join("\n");
}

const MAX_TRIES = 5;

/** The report as a message that can be forwarded to the channel as it is. */
async function sendReady(chatId: number, r: FanReport) {
  // Telegram plays MP4 and MOV; a WebM video stays on the site (it still goes into the post).
  const list = [
    ...r.photos.map((src) => ({ src, kind: "photo" as const })),
    ...(r.video && !r.video.endsWith(".webm") ? [{ src: r.video, kind: "video" as const }] : []),
  ];
  const caption = channelText(r, list.length > 0);
  if (!list.length) return sendTelegram(chatId, caption);
  const files: TgFile[] = [];
  for (const { src, kind } of list) {
    const name = path.basename(src);
    const known = r.tg?.find((f) => f.src === src);
    if (known) files.push({ kind, name, fileId: known.fileId });
    else {
      const raw = await fs.promises.readFile(path.join(pendingDir(r.id), name));
      if (kind === "video") files.push({ kind, name, data: raw });
      else files.push({ kind, name: name.replace(/\.\w+$/, ".jpg"), data: await (await import("sharp")).default(raw).jpeg({ quality: 90 }).toBuffer() });
    }
  }
  const ids = await sendTelegramFiles(chatId, files, caption);
  // Kept to recognise these files when they come back in a channel post. The report is read
  // again: it may have been edited in the panel during the upload.
  const tg = list.map((f, i) => ({ ...f, ...ids[i] })).filter((f) => f.uid);
  saveFanReports(getFanReports().map((x) => (x.id === r.id ? { ...x, tg } : x)));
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
          const [reportId, stage] = id.split("#");
          const next = (after?: string) =>
            patchRecipient(username, { queue: waiting(username).flatMap((x) => (x === id ? (after ? [after] : []) : [x])), lastError: undefined, tries: undefined });
          const r = getFanReports().find((x) => x.id === reportId);
          // Already reviewed or deleted: nothing left to tell.
          if (r?.status !== "pending") {
            next();
            continue;
          }
          if (!stage) {
            await sendTelegram(chatId, reportNotice(r, getFans().find((f) => f.id === r.fanId), siteUrl()));
            next(`${id}#media`);
            continue;
          }
          try {
            await sendReady(chatId, r);
          } catch (e) {
            const tries = (getRecipients().find((p) => p.username === username)?.tries ?? 0) + 1;
            patchRecipient(username, { tries });
            if (tries < MAX_TRIES) throw e;
            await sendTelegram(chatId, `⚠️ عکس و ویدیوی گزارش «${r.title}» به تلگرام نرسید (${(e as Error).message}) آن را در پنل ببینید و منتشر کنید.`);
          }
          next();
          patchRecipient(username, { lastSent: new Date().toISOString() });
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
