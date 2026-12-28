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
import { getRecipients, patchRecipient, queueReport, queueRoomAsk } from "./owner-chat";
import { hasTelegramLogin, sendTelegram, sendTelegramFiles, watchRoomAsks, type TgFile } from "./telegram-login";
import { lightVideo } from "./video-small.ts";
import { askButtons } from "./room-asks";
import { getVoice } from "./voice";
import { VOICE_NAME } from "./voice-rules";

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

export function roomAskNotice(fan: Fan, topic: string | undefined, site: string): string {
  const full = `${fan.firstName ?? ""} ${fan.lastName ?? ""}`.trim();
  return [
    `🎙 درخواست ساخت اتاق در ${VOICE_NAME}`,
    "",
    `👤 نام: ${full || fan.name}`,
    `📱 موبایل: ${fan.phone}`,
    `🗓 عضویت: ${faDate(fan.createdAt)}`,
    topic && `📝 موضوع: ${topic}`,
    site && `\nیا در پنل:\n${site}/admin/voice/`,
  ]
    .filter((l) => typeof l === "string")
    .join("\n");
}

const MAX_TRIES = 5;

type Part = "all" | "no-video" | "video";

/**
 * The report as a message that can be forwarded to the channel as it is. When the whole message
 * can't be delivered, the video goes separately: the site adds it to the post by itself.
 */
async function sendReady(chatId: number, r: FanReport, part: Part) {
  const list = [
    ...(part === "video" ? [] : r.photos.map((src) => ({ src, kind: "photo" as const }))),
    ...(r.video && part !== "no-video" ? [{ src: r.video, kind: "video" as const }] : []),
  ];
  const caption =
    part === "video"
      ? `🎬 ویدیوی گزارش «${r.title}» جدا رسید. لازم نیست فورواردش کنید: وقتی پیام اصلی گزارش را به کانال بفرستید، این ویدیو خودکار در خبر سایت می‌آید.`
      : channelText(r, list.length > 0);
  if (!list.length) return sendTelegram(chatId, caption);
  const files: TgFile[] = [];
  for (const { src, kind } of list) {
    const file = path.join(pendingDir(r.id), path.basename(src));
    const known = r.tg?.find((f) => f.src === src);
    if (known) files.push({ kind, name: path.basename(src), fileId: known.fileId });
    else if (kind === "video") files.push({ kind, name: "video.mp4", data: await fs.promises.readFile(await lightVideo(file)) });
    else files.push({ kind, name: "photo.jpg", data: await (await import("sharp")).default(await fs.promises.readFile(file)).jpeg({ quality: 90 }).toBuffer() });
  }
  const ids = await sendTelegramFiles(chatId, files, caption);
  // Kept to recognise these files when they come back in a channel post. The report is read
  // again: it may have been edited in the panel during the upload.
  const sent = list.map((f, i) => ({ ...f, ...ids[i], ...(part === "video" ? { apart: true } : {}) })).filter((f) => f.uid);
  saveFanReports(getFanReports().map((x) => (x.id === r.id ? { ...x, tg: [...(x.tg ?? []).filter((o) => !sent.some((n) => n.src === o.src)), ...sent] } : x)));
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
          if (id.startsWith("ask:")) {
            const fan = getFans().find((f) => `ask:${f.id}` === id);
            // Already answered in the panel: nothing left to tell.
            const waits = !!fan && !!getVoice().asks?.includes(fan.id);
            if (waits) await sendTelegram(chatId, roomAskNotice(fan, getVoice().askText?.[fan.id], siteUrl()), askButtons(fan.id));
            next();
            if (waits) patchRecipient(username, { lastSent: new Date().toISOString() });
            continue;
          }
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
            await sendReady(chatId, r, stage === "video" ? "video" : "all");
          } catch (e) {
            const why = (e as Error).message;
            if (stage === "media" && r.video) {
              // The video is what makes it heavy: the rest goes now, the video keeps trying.
              await sendReady(chatId, r, "no-video");
              await sendTelegram(chatId, `⏳ ویدیوی گزارش «${r.title}» هنوز به تلگرام نرسیده است (${why}) چند بار دیگر خودکار امتحان می‌شود. در خبر سایت می‌آید، حتی اگر اینجا نرسد.`);
              next(`${reportId}#video`);
              patchRecipient(username, { lastError: why });
              break;
            }
            const tries = (getRecipients().find((p) => p.username === username)?.tries ?? 0) + 1;
            patchRecipient(username, { tries });
            if (tries < MAX_TRIES) throw e;
            await sendTelegram(chatId, `⚠️ ${stage === "video" ? "ویدیوی" : "فایل‌های"} گزارش «${r.title}» به تلگرام نرسید (${why}) آن را در پنل ببینید.`);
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

/** The same for a fan who asks to be allowed to open voice rooms. */
export function noticeRoomAsk(fanId: string) {
  queueRoomAsk(fanId);
  void flushReportNotices();
  void watchRoomAsks();
}
