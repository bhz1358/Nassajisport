// Publishing a «خبرنگار هوادار» report as a news post, from the panel or when an admin puts it
// in the Telegram channel (lib/telegram-sync.ts).

import { autoCover } from "./auto-cover";
import { sendBale, siteUrl } from "./bale-login";
import { getAllPosts, getCategories, nextPostId, normalizePath, saveCategories, savePosts } from "./content";
import { FAN_CATEGORY, getFanReports, publishFiles, removePendingFiles, reportHtml, saveFanReports, textToHtml, type FanReport } from "./fan-reports";
import { fanReach, getFans } from "./fans";
import { autoExcerpt } from "./seo-auto.ts";
import { slugify } from "./slug.ts";
import { sendTelegram } from "./telegram-login";
import type { Post } from "./types";

export const saveReport = (r: FanReport) => saveFanReports(getFanReports().map((x) => (x.id === r.id ? r : x)));

export async function tellFan(fanId: string, text: string) {
  const fan = getFans().find((f) => f.id === fanId);
  const reach = fan && fan.remind !== false ? fanReach(fan) : undefined;
  if (!reach) return;
  try {
    await (reach.via === "telegram" ? sendTelegram(reach.chat, text) : sendBale(reach.chat, text));
  } catch {
    /* the fan blocked the bot, or it's unreachable: the site still shows the status */
  }
}

export function ensureFanCategory() {
  if (!getCategories().some((c) => c.slug === FAN_CATEGORY.slug)) saveCategories([...getCategories(), FAN_CATEGORY]);
}

type Options = {
  by: string;
  /** More pictures and videos already saved on the site (added to the post in the channel). */
  extra?: { photos: string[]; videos: string[] };
  tags?: string[];
};

/** `r` as it should appear (edited texts, chosen photos and video). The fan is told. */
export async function publishFanReport(r: FanReport, { by, extra, tags = [] }: Options): Promise<Post> {
  ensureFanCategory();
  const files = await publishFiles(r, r.photos, !!r.video);
  const photos = [...files.photos, ...(extra?.photos ?? [])];
  const [video, ...moreVideos] = [files.video, ...(extra?.videos ?? [])].filter((v): v is string => !!v);
  const more = moreVideos.map((v) => `<figure><video src="${v}" controls playsinline preload="metadata"></video></figure>`).join("\n");
  const posts = getAllPosts();
  const base = slugify(r.title).slice(0, 80) || `fan-report-${r.id.slice(0, 6)}`;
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
    createdBy: by,
    excerpt: autoExcerpt(textToHtml(r.text)) || r.title,
    content: reportHtml(r, photos, video, more),
    categories: [FAN_CATEGORY.slug, "news"],
    tags: [...new Set([FAN_CATEGORY.name, ...tags])],
    featuredImage: files.cover ?? photos[0] ?? (await autoCover(r.title, r.text)),
    status: "publish",
  };
  savePosts([post, ...posts]);
  saveReport({ ...r, status: "published", postId: post.id, reviewedAt: now, reviewedBy: by });
  removePendingFiles(r.id);
  const site = siteUrl();
  void tellFan(r.fanId, `🎉 گزارش شما «${r.title}» در نساجی اسپرت با نام شما منتشر شد. ممنون از همراهی‌تان!${site ? `\n${site}${post.path}` : ""}`);
  return post;
}
