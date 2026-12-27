// Posting JSON to the SMS provider. Node's usual first TLS message (with the post-quantum key) is
// bigger than one packet, and some firewalls on the way drop it: the connection then hangs although
// curl works. Here only the classic curves are offered, so it fits in one packet. The certificate
// is checked as usual.
//
// Only connecting is tried again: once the request may have been sent, a second try could send
// (and charge for) a second message.

import http from "node:http";
import https from "node:https";
import type { TLSSocket } from "node:tls";

type Options = { tries?: number; connectMs?: number; answerMs?: number; tls?: https.RequestOptions };
class NotConnected extends Error {}

function once(url: URL, body: string, { connectMs = 6000, answerMs = 15_000, tls = {} }: Options): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const secure = url.protocol === "https:";
    let stage: "tcp" | "tls" | "open" = "tcp";
    const req = (secure ? https : http).request(url, {
      method: "POST",
      agent: false,
      headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(body) },
      ...(secure ? { ecdhCurve: "X25519:P-256:P-384", ...tls } : {}),
    });
    const fail = (e: Error & { code?: string }) => {
      clearTimeout(timer);
      const why = e.code || e.message;
      if (stage === "open") return reject(new Error(`پاسخ نیامد: ${why}`));
      reject(new NotConnected(`${stage === "tcp" ? "مرحلهٔ TCP" : "مرحلهٔ TLS"}: ${why}`));
    };
    let timer = setTimeout(() => req.destroy(new Error("timeout")), connectMs);
    const open = () => {
      stage = "open";
      clearTimeout(timer);
      timer = setTimeout(() => req.destroy(new Error("timeout")), answerMs);
      // Written only now, so a failure before this point is sure to have sent nothing.
      req.end(body);
    };
    req.on("socket", (s) => {
      s.once("connect", () => (secure ? (stage = "tls") : open()));
      if (secure) (s as TLSSocket).once("secureConnect", open);
    });
    req.on("error", fail);
    req.on("response", (res) => {
      const parts: Buffer[] = [];
      res.on("data", (d) => parts.push(d));
      res.on("error", fail);
      res.on("end", () => {
        clearTimeout(timer);
        resolve({ status: res.statusCode ?? 502, body: Buffer.concat(parts).toString("utf8") });
      });
    });
  });
}

export async function postSms(address: string, data: object, options: Options = {}): Promise<{ status: number; body: string }> {
  const tries = options.tries ?? 3;
  for (let i = 1; ; i++) {
    try {
      return await once(new URL(address), JSON.stringify(data), options);
    } catch (e) {
      if (!(e instanceof NotConnected) || i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}
