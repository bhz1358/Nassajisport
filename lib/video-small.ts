// A light copy of a fan's video for Telegram: phones record 30 MB in a few seconds, and the
// server's way to Telegram (a VPN) is slow. The site itself keeps the original.

import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const SMALL = 5 * 1024 * 1024;

/**
 * MP4 (H.264, at most 1280 px), written next to the original and reused. Returns the original's
 * path when it is already light, ffmpeg is missing, or the conversion fails.
 */
export async function lightVideo(file: string): Promise<string> {
  const isMp4 = file.endsWith(".mp4");
  const size = fs.statSync(file).size;
  if (isMp4 && size <= SMALL) return file;
  const out = path.join(path.dirname(file), `tg-${path.basename(file, path.extname(file))}.mp4`);
  if (fs.existsSync(out)) return out;
  const tmp = `${out}.part`;
  try {
    // prettier-ignore
    await run("nice", ["-n", "15", "ffmpeg", "-nostdin", "-y", "-loglevel", "error", "-protocol_whitelist", "file", "-i", file,
      "-map", "0:v:0", "-map", "0:a:0?", "-vf", "scale='if(gte(iw,ih),min(1280,iw),-2)':'if(gte(iw,ih),-2,min(1280,ih))',scale=trunc(iw/2)*2:trunc(ih/2)*2",
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "28", "-maxrate", "1500k", "-bufsize", "3000k", "-pix_fmt", "yuv420p", "-threads", "2",
      "-c:a", "aac", "-b:a", "96k", "-movflags", "+faststart", "-f", "mp4", tmp], { timeout: 8 * 60_000 });
    if (isMp4 && fs.statSync(tmp).size >= size) {
      fs.rmSync(tmp, { force: true });
      return file;
    }
    fs.renameSync(tmp, out);
    return out;
  } catch (e) {
    fs.rmSync(tmp, { force: true });
    console.error("light video:", (e as Error).message.slice(0, 300));
    return file;
  }
}
