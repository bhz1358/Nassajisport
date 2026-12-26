import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { PHOTO_WIDTHS } from "./photo-sizes.ts";

// Smaller copies of uploaded photos, made on first use. They are only a cache (outside the data
// folder and its backups): made again when missing.
const CACHE = path.join(process.cwd(), ".next", "cache", "photos");
const RESIZABLE = /\.(jpe?g|png|webp|avif)$/i;
/** Photos made at the same time; the rest wait, so a busy page doesn't take the whole server. */
const AT_ONCE = 2;

const making = new Map<string, Promise<Buffer | undefined>>();
const waiting: (() => void)[] = [];
let running = 0;

async function make(full: string, w: number, out: string): Promise<Buffer | undefined> {
  if (running >= AT_ONCE) await new Promise<void>((go) => waiting.push(go));
  else running++;
  try {
    const sharp = (await import("sharp")).default;
    const img = sharp(full);
    const { width = 0, height = 0, orientation = 1, pages = 1 } = await img.metadata();
    if (pages > 1 || (orientation >= 5 ? height : width) <= w) return undefined; // animated, or small already
    const buf = await img.rotate().resize({ width: w }).webp({ quality: 76 }).toBuffer();
    if (buf.length >= fs.statSync(full).size) return undefined;
    try {
      fs.mkdirSync(CACHE, { recursive: true });
      const tmp = `${out}.${process.pid}.tmp`;
      fs.writeFileSync(tmp, buf);
      fs.renameSync(tmp, out);
    } catch {
      /* no room for the cache: the copy is still sent */
    }
    return buf;
  } catch {
    return undefined;
  } finally {
    const next = waiting.shift();
    if (next) next();
    else running--;
  }
}

/** The photo at one of PHOTO_WIDTHS as WebP; undefined when the original should be sent. */
export async function resizedPhoto(full: string, stat: fs.Stats, w: number): Promise<Buffer | undefined> {
  if (!PHOTO_WIDTHS.includes(w) || !RESIZABLE.test(full)) return undefined;
  const key = crypto.createHash("sha1").update(`${full}|${stat.mtimeMs}|${stat.size}|${w}`).digest("hex");
  const out = path.join(CACHE, `${key}.webp`);
  try {
    return await fs.promises.readFile(out);
  } catch {
    /* not made yet */
  }
  let job = making.get(key);
  if (!job) {
    job = make(full, w, out).finally(() => making.delete(key));
    making.set(key, job);
  }
  return job;
}
