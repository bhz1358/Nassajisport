import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { looksLike } from "./media";
import { readStore, UPLOADS_DIR, writeStore } from "./store";

// «خبرنگار هوادار»: fans send photos, a video and a short report from the stadium; the
// editors review it in the panel and publish the best as a news post under the fan's name.
// Until then the files sit in uploads/fan-pending/<id>/, which only panel users can open.

export type FanReport = {
  id: string;
  fanId: string;
  /** The name it would be published under (the fan's contest name at the time). */
  fanName: string;
  title: string;
  text: string;
  /** /uploads/fan-pending/<id>/… until published, then the public copies. */
  photos: string[];
  video?: string;
  status: "pending" | "published" | "rejected";
  at: string;
  reviewedAt?: string;
  reviewedBy?: string;
  /** Why it was turned down (shown to the fan). */
  note?: string;
  postId?: number;
  /** Its files as Telegram knows them, once sent to an admin (`src`: the file here). */
  tg?: { src: string; kind: "photo" | "video"; fileId: string; uid: string; /** Went in a message of its own. */ apart?: boolean }[];
};

export const MAX_VIDEO_BYTES = 30 * 1024 * 1024;
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export const MAX_PHOTOS = 6;
/** nginx takes at most 64 MB in one request; the form keeps under this. */
export const MAX_TOTAL_BYTES = 60 * 1024 * 1024;
export const MAX_PENDING = 3;
export const MAX_PER_DAY = 5;
export const PENDING_DIR = "fan-pending";
export const FAN_CATEGORY = { slug: "fan-reporter", name: "خبرنگار هوادار" };

const STORE = "fan-reports";
export const getFanReports = () => readStore<FanReport[]>(STORE, () => []);
export const saveFanReports = (list: FanReport[]) => writeStore(STORE, list);

const PHOTO_EXT = [".jpg", ".jpeg", ".png", ".webp", ".heic", ".heif", ".avif"];
const VIDEO_EXT = [".mp4", ".webm", ".mov"];

/** Why this fan can't send another report now, if they can't. */
export function sendProblem(fanId: string, now = Date.now()): string | undefined {
  const mine = getFanReports().filter((r) => r.fanId === fanId);
  if (mine.filter((r) => r.status === "pending").length >= MAX_PENDING)
    return `${MAX_PENDING} گزارش شما هنوز در انتظار بررسی است؛ بعد از بررسی آن‌ها گزارش تازه بفرستید.`;
  if (mine.filter((r) => now - Date.parse(r.at) < 86_400_000).length >= MAX_PER_DAY) return "امروز به اندازهٔ کافی گزارش فرستاده‌اید؛ فردا دوباره امتحان کنید.";
  return undefined;
}

async function savePhoto(dir: string, file: File, i: number): Promise<string> {
  const ext = path.extname(file.name).toLowerCase() || ".jpg";
  if (!PHOTO_EXT.includes(ext) && !file.type.startsWith("image/")) throw new Error("فقط عکس (jpg، png، webp) فرستاده شود.");
  if (file.size > MAX_PHOTO_BYTES) throw new Error("حجم هر عکس باید کمتر از ۱۵ مگابایت باشد.");
  const input = Buffer.from(await file.arrayBuffer());
  // Turned into WebP (at most 1920 px) so phones' large photos don't fill the disk; this
  // also makes sure it really is a picture.
  let out: Buffer;
  try {
    const sharp = (await import("sharp")).default;
    out = await sharp(input).rotate().resize(1920, 1920, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new Error("یکی از عکس‌ها باز نشد؛ عکس JPG یا PNG بفرستید.");
  }
  const name = `photo-${i + 1}-${crypto.randomBytes(3).toString("hex")}.webp`;
  fs.writeFileSync(path.join(dir, name), out);
  return name;
}

async function saveVideo(dir: string, file: File): Promise<string> {
  const ext = path.extname(file.name).toLowerCase();
  if (!VIDEO_EXT.includes(ext)) throw new Error("ویدیو باید MP4، MOV یا WebM باشد.");
  if (file.size > MAX_VIDEO_BYTES) throw new Error("حجم ویدیو نباید بیشتر از ۳۰ مگابایت باشد.");
  const buf = Buffer.from(await file.arrayBuffer());
  if (!looksLike(buf, ext)) throw new Error("فایل ویدیو خراب است یا ویدیو نیست.");
  const name = `video-${crypto.randomBytes(3).toString("hex")}${ext}`;
  fs.writeFileSync(path.join(dir, name), buf);
  return name;
}

/** Saves a new report from the fan's form. Throws an Error with a message for the fan. */
export async function createFanReport(input: { fanId: string; fanName: string; title: string; text: string; photos: File[]; video?: File }) {
  const title = input.title.trim().slice(0, 120);
  const text = input.text.trim().slice(0, 5000);
  const photos = input.photos.filter((f) => f.size > 0);
  const video = input.video && input.video.size > 0 ? input.video : undefined;
  if (title.length < 5) throw new Error("یک عنوان کوتاه (دست‌کم ۵ حرف) بنویسید.");
  if (!text && !photos.length && !video) throw new Error("دست‌کم یک عکس، ویدیو یا متن گزارش بفرستید.");
  if (photos.length > MAX_PHOTOS) throw new Error(`حداکثر ${MAX_PHOTOS} عکس.`);
  const problem = sendProblem(input.fanId);
  if (problem) throw new Error(problem);

  const id = crypto.randomBytes(8).toString("hex");
  const dir = path.join(UPLOADS_DIR, PENDING_DIR, id);
  fs.mkdirSync(dir, { recursive: true });
  try {
    const names: string[] = [];
    for (const [i, f] of photos.entries()) names.push(await savePhoto(dir, f, i));
    const videoName = video ? await saveVideo(dir, video) : undefined;
    const url = (n: string) => `/uploads/${PENDING_DIR}/${id}/${n}`;
    const report: FanReport = {
      id,
      fanId: input.fanId,
      fanName: input.fanName,
      title,
      text,
      photos: names.map(url),
      video: videoName && url(videoName),
      status: "pending",
      at: new Date().toISOString(),
    };
    saveFanReports([report, ...getFanReports()]);
    return report;
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw e;
  }
}

/** The report's own folder (pending or published copies). */
export const pendingDir = (id: string) => path.join(UPLOADS_DIR, PENDING_DIR, id);

/** Plain text → safe paragraphs. */
export const textToHtml = (t: string) =>
  t
    .split(/\n{2,}|\r\n\r\n/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`)
    .join("\n");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Copies a pending file to the public uploads (/uploads/fan/<year>/<month>/…) and returns its URL. */
function publishFile(url: string, id: string): string | undefined {
  const name = url.split("/").pop();
  if (!name || !url.startsWith(`/uploads/${PENDING_DIR}/${id}/`)) return url.startsWith("/uploads/") ? url : undefined;
  const from = path.join(pendingDir(id), name);
  if (!fs.existsSync(from)) return undefined;
  const now = new Date();
  const dir = path.join("fan", String(now.getFullYear()), String(now.getMonth() + 1).padStart(2, "0"));
  fs.mkdirSync(path.join(UPLOADS_DIR, dir), { recursive: true });
  const out = `${id.slice(0, 6)}-${name}`;
  fs.copyFileSync(from, path.join(UPLOADS_DIR, dir, out));
  return `/uploads/${dir.split(path.sep).join("/")}/${out}`;
}

export const creditHtml = (name: string) => `<p class="fan-reporter-credit">📸 گزارش و تصاویر: <strong>${esc(name)}</strong>، خبرنگار هوادار نساجی اسپرت</p>`;

/** The post body: the report's text, then its photos and video, then who sent it. */
export function reportHtml(r: { text: string; fanName: string; title: string }, photos: string[], video?: string, more = "") {
  const parts = [textToHtml(r.text)];
  // The first photo is the post's cover, shown above the text.
  photos.slice(1).forEach((p, i) => parts.push(`<figure><img src="${esc(p)}" alt="${esc(`${r.title} - عکس ${i + 2}`)}" loading="lazy"></figure>`));
  if (video) parts.push(`<figure><video src="${esc(video)}" controls playsinline preload="metadata"></video></figure>`);
  parts.push(more, creditHtml(r.fanName));
  return parts.filter(Boolean).join("\n");
}

/**
 * Turns the (edited) report into public files: the chosen photos and the video are copied to the
 * public uploads, the first photo also as the post's 16:9 cover. Returns the post's parts.
 */
export async function publishFiles(r: FanReport, photos: string[], withVideo: boolean) {
  const pub = photos.map((p) => publishFile(p, r.id)).filter((u): u is string => !!u);
  const video = withVideo && r.video ? publishFile(r.video, r.id) : undefined;
  let cover = pub[0];
  if (cover) {
    try {
      const { fitToFrame } = await import("./photo-frame.ts");
      const full = path.join(UPLOADS_DIR, cover.replace(/^\/uploads\//, ""));
      const framed = (await fitToFrame(fs.readFileSync(full))).buffer;
      const coverPath = full.replace(/\.webp$/, "-cover.webp");
      fs.writeFileSync(coverPath, framed);
      cover = cover.replace(/\.webp$/, "-cover.webp");
    } catch {
      /* keep the photo itself as the cover */
    }
  }
  return { photos: pub, video, cover };
}

/** Removes a report's pending files (after it was published or turned down). */
export const removePendingFiles = (id: string) => fs.rmSync(pendingDir(id), { recursive: true, force: true });
