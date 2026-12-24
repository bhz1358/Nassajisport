// Posting a form with large files over a slow connection. fetch() gives up when the answer
// hasn't come five minutes after the start, even while the upload is still moving; here only a
// connection that stands still is given up.

import http from "node:http";
import https from "node:https";
import "./net-tuning.ts";

export async function postForm(url: string, fd: FormData, { idleMs = 90_000, totalMs = 40 * 60_000 } = {}): Promise<{ status: number; body: string }> {
  const form = new Response(fd);
  const data = Buffer.from(await form.arrayBuffer());
  return new Promise((resolve, reject) => {
    const req = (url.startsWith("https:") ? https : http).request(url, {
      method: "POST",
      headers: { "Content-Type": form.headers.get("content-type")!, "Content-Length": data.length },
      signal: AbortSignal.timeout(totalMs),
    });
    req.setTimeout(idleMs, () => req.destroy(Object.assign(new Error("ETIMEDOUT"), { code: "ETIMEDOUT" })));
    req.on("error", reject);
    req.on("response", (res) => {
      const parts: Buffer[] = [];
      res.on("data", (c: Buffer) => parts.push(c));
      res.on("error", reject);
      res.on("end", () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(parts).toString("utf8") }));
    });
    // In pieces, so that every piece sent counts as movement.
    let at = 0;
    const more = () => {
      while (at < data.length) {
        const piece = data.subarray(at, (at += 64 * 1024));
        if (!req.write(piece)) return void req.once("drain", more);
      }
      req.end();
    };
    more();
  });
}
