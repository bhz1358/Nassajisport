import fs from "node:fs";
import path from "node:path";
import { getPanelUser } from "@/lib/auth";
import { isPendingFile, MEDIA_TYPES, resolveUpload } from "@/lib/media";
import { resizedPhoto } from "@/lib/photo-resize";
import { can } from "@/lib/roles";

/** Reads bytes start..end (inclusive) of a file. */
function readRange(full: string, start: number, end: number): Buffer {
  const buf = Buffer.alloc(end - start + 1);
  const fd = fs.openSync(full, "r");
  try {
    fs.readSync(fd, buf, 0, buf.length, start);
  } finally {
    fs.closeSync(fd);
  }
  return buf;
}

// Serves files from DATA_DIR/uploads: media uploaded in the admin panel and the
// old WordPress uploads folder (copied there during migration).
// Byte ranges are supported because browsers (Safari above all) fetch videos in parts.
export async function GET(req: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path: parts } = await params;
  let full: string | null = null;
  try {
    full = resolveUpload(parts.map((p) => decodeURIComponent(p)).join("/"));
  } catch {
    /* a broken %-code: not found */
  }
  const type = full && MEDIA_TYPES[path.extname(full).toLowerCase()];
  if (!full || !type) return new Response("Not found", { status: 404 });
  // Fan reports waiting for review: only the editors see them. Asked of the file itself, not of the
  // address, which can be written in other ways (x%2F..%2Ffan-pending/…).
  const pending = isPendingFile(full);
  if (pending) {
    const user = await getPanelUser();
    if (!user || !can(user.role, "publish")) return new Response("Not found", { status: 404 });
  }
  let stat: fs.Stats;
  try {
    stat = fs.statSync(full);
    if (!stat.isFile()) throw new Error();
  } catch {
    return new Response("Not found", { status: 404 });
  }
  const headers: Record<string, string> = {
    "Content-Type": type,
    "Accept-Ranges": "bytes",
    "Cache-Control": pending ? "private, no-store" : "public, max-age=31536000, immutable",
    "X-Content-Type-Options": "nosniff",
  };

  // A smaller copy for a phone or a small card (lib/photo-sizes.ts).
  const w = Number(new URL(req.url).searchParams.get("w"));
  const small = w && !pending ? await resizedPhoto(full, stat, w) : undefined;
  if (small) return new Response(new Uint8Array(small), { headers: { ...headers, "Accept-Ranges": "none", "Content-Type": "image/webp", "Content-Length": String(small.length) } });

  const range = req.headers.get("range");
  const m = range && /^bytes=(\d*)-(\d*)$/.exec(range.trim());
  if (range && stat.size > 0) {
    let start = m && m[1] ? Number(m[1]) : NaN;
    let end = m && m[2] ? Number(m[2]) : stat.size - 1;
    if (m && !m[1] && m[2]) {
      // "bytes=-500": the last 500 bytes.
      start = Math.max(0, stat.size - Number(m[2]));
      end = stat.size - 1;
    }
    end = Math.min(end, stat.size - 1);
    if (!m || Number.isNaN(start) || start > end) {
      return new Response(null, { status: 416, headers: { ...headers, "Content-Range": `bytes */${stat.size}` } });
    }
    return new Response(new Uint8Array(readRange(full, start, end)), {
      status: 206,
      headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${stat.size}`, "Content-Length": String(end - start + 1) },
    });
  }

  return new Response(new Uint8Array(fs.readFileSync(full)), {
    headers: { ...headers, "Content-Length": String(stat.size) },
  });
}
