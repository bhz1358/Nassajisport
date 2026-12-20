import fs from "node:fs";
import { APK_FILE, countAppEvent } from "@/lib/app-stats";

// The Android app file goes through here (not public/) so each download is counted.

export async function GET(req: Request) {
  let data: Buffer;
  try {
    data = fs.readFileSync(APK_FILE);
  } catch {
    return new Response("Not found", { status: 404 });
  }
  // Download managers that resume a download ask for the rest; count only the start.
  const range = req.headers.get("range");
  if (!range || /^bytes=0-/.test(range)) countAppEvent({ type: "download" });
  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": "application/vnd.android.package-archive",
      "Content-Length": String(data.length),
      "Content-Disposition": 'attachment; filename="nassajisport.apk"',
      "Cache-Control": "no-cache",
      "X-Robots-Tag": "noindex",
    },
  });
}
