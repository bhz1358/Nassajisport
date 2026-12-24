"use server";

import { redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth";
import { sendBale, siteUrl } from "@/lib/bale-login";
import { flushReportNotices } from "@/lib/fan-report-notice";
import { getAllPosts, getCategories, nextPostId, normalizePath, saveCategories, savePosts } from "@/lib/content";
import { FAN_CATEGORY, getFanReports, publishFiles, removePendingFiles, reportHtml, saveFanReports, textToHtml, type FanReport } from "@/lib/fan-reports";
import { fanReach, getFans } from "@/lib/fans";
import { str, withError } from "@/lib/form";
import { addRecipient, cleanUsername, getRecipients, removeRecipient } from "@/lib/owner-chat";
import { autoExcerpt } from "@/lib/seo-auto";
import { slugify } from "@/lib/slug";
import { pollTelegramLogin, sendTelegram, telegramLoginState } from "@/lib/telegram-login";
import type { Post } from "@/lib/types";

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

const save = (r: FanReport) => saveFanReports(getFanReports().map((x) => (x.id === r.id ? r : x)));

async function tellFan(fanId: string, text: string) {
  const fan = getFans().find((f) => f.id === fanId);
  const reach = fan && fan.remind !== false ? fanReach(fan) : undefined;
  if (!reach) return;
  try {
    await (reach.via === "telegram" ? sendTelegram(reach.chat, text) : sendBale(reach.chat, text));
  } catch {
    /* the fan blocked the bot, or it's unreachable: the site still shows the status */
  }
}

export async function saveReport(fd: FormData) {
  await requireAccess("publish");
  const r = edited(fd);
  // Unticked photos are only hidden from the post; the files stay until it's published.
  const all = getFanReports().find((x) => x.id === r.id)!;
  save({ ...all, title: r.title, fanName: r.fanName, text: r.text });
  redirect(`${BACK}?ok=saved#r-${r.id}`);
}

export async function publishReport(fd: FormData) {
  const me = await requireAccess("publish");
  const r = edited(fd);
  if (r.status === "published") redirect(withError(BACK, "این گزارش قبلاً منتشر شده است."));
  if (!r.text && !r.photos.length && !r.video) redirect(withError(`${BACK}#r-${r.id}`, "برای انتشار دست‌کم متن یا یک عکس لازم است."));

  if (!getCategories().some((c) => c.slug === FAN_CATEGORY.slug)) saveCategories([...getCategories(), FAN_CATEGORY]);
  const files = await publishFiles(r, r.photos, !!r.video);
  const content = reportHtml(r, files.photos, files.video);
  const posts = getAllPosts();
  const base = slugify(r.title) || `fan-report-${r.id.slice(0, 6)}`;
  let slug = base;
  for (let i = 2; posts.some((p) => p.path === normalizePath(`/${slug}/`)); i++) slug = `${base}-${i}`;
  const now = new Date().toISOString();
  const post: Post = {
    id: nextPostId(),
    type: "post",
    title: r.title,
    slug,
    path: normalizePath(`/${slug}/`),
    date: now,
    modified: now,
    author: r.fanName,
    createdBy: me.username,
    excerpt: autoExcerpt(textToHtml(r.text)) || r.title,
    content,
    categories: [FAN_CATEGORY.slug, "news"],
    tags: ["خبرنگار هوادار"],
    featuredImage: files.cover,
    status: "publish",
  };
  savePosts([post, ...posts]);
  save({ ...r, status: "published", postId: post.id, reviewedAt: now, reviewedBy: me.username });
  removePendingFiles(r.id);
  const site = siteUrl();
  await tellFan(r.fanId, `🎉 گزارش شما «${r.title}» در نساجی اسپرت با نام شما منتشر شد. ممنون از همراهی‌تان!${site ? `\n${site}${post.path}` : ""}`);
  redirect(`${BACK}?ok=${encodeURIComponent("گزارش منتشر شد. برای ویرایش بیشتر از «ویرایش خبر» استفاده کنید.")}`);
}

export async function rejectReport(fd: FormData) {
  const me = await requireAccess("publish");
  const r = getFanReports().find((x) => x.id === str(fd, "id"));
  if (!r || r.status !== "pending") redirect(BACK);
  const note = str(fd, "note").slice(0, 200) || undefined;
  save({ ...r, status: "rejected", note, reviewedAt: new Date().toISOString(), reviewedBy: me.username });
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
  if (act === "delete") return deleteReport(fd);
  return saveReport(fd);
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

export async function removeRecipientAction(fd: FormData) {
  await requireAccess("settings");
  removeRecipient(str(fd, "username"));
  redirect(`${BACK}?ok=saved`);
}
