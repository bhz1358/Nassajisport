// Posting JSON to the SMS provider. Node's usual first TLS message (with the post-quantum key) is
// bigger than one packet, and some firewalls on the way drop it: the connection then hangs although
// curl works. Here only the classic curves are offered, so it fits in one packet. The certificate
// is checked as usual.
//
// Only connecting is tried again: once the request may have been sent, a second try could send
// (and charge for) a second message.

import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import type { TLSSocket } from "node:tls";

/** Failed before anything was sent. */
export class NotConnected extends Error {}

/** Last resort when no name server answers. Safe: the certificate is checked against the name. */
const KNOWN: Record<string, string> = { "console.melipayamak.com": "85.198.11.3", "rest.payamak-panel.com": "46.245.77.196" };

type Ask = (host: string) => Promise<string[]>;
const direct: Ask = (host) => new dns.promises.Resolver({ timeout: 1500, tries: 2 }).resolve4(host);
const system: Ask = async (host) => (await dns.promises.lookup(host, { all: true, family: 4 })).map((a) => a.address);
const within = <T>(p: Promise<T>, ms: number) => new Promise<T>((ok, no) => {
  const t = setTimeout(() => no(new Error("timeout")), ms);
  p.then(ok, no).finally(() => clearTimeout(t));
});

/**
 * The host's address. The system's lookup waits in one short queue with all other lookups of the
 * site: two names that get no answer hold up every new connection. So the name server is asked
 * directly first.
 */
export async function addressOf(host: string, ask: Ask[] = [direct, system], ms = 3500): Promise<string> {
  if (net.isIP(host)) return host;
  for (const a of ask) {
    const list = await within(a(host), ms).catch(() => []);
    if (list.length) return list[0];
  }
  if (KNOWN[host]) return KNOWN[host];
  throw new NotConnected("مرحلهٔ DNS: نشانی پیدا نشد");
}

type Options = { tries?: number; connectMs?: number; answerMs?: number; tls?: https.RequestOptions };

async function once(url: URL, body: string, type: string, { connectMs = 6000, answerMs = 15_000, tls = {} }: Options): Promise<{ status: number; body: string }> {
  const address = await addressOf(url.hostname);
  return new Promise((resolve, reject) => {
    const secure = url.protocol === "https:";
    let stage: "tcp" | "tls" | "open" = "tcp";
    const req = (secure ? https : http).request(url, {
      method: "POST",
      agent: false,
      lookup: (_h, o, cb) => (o.all ? cb(null, [{ address, family: 4 }]) : cb(null, address, 4)),
      headers: { "Content-Type": type, "Content-Length": Buffer.byteLength(body) },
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

/** `data`: an object goes as JSON, URLSearchParams as a form. */
export async function postSms(address: string, data: object, options: Options = {}): Promise<{ status: number; body: string }> {
  const tries = options.tries ?? 3;
  for (let i = 1; ; i++) {
    try {
      return await (data instanceof URLSearchParams
        ? once(new URL(address), data.toString(), "application/x-www-form-urlencoded", options)
        : once(new URL(address), JSON.stringify(data), "application/json", options));
    } catch (e) {
      if (!(e instanceof NotConnected) || i >= tries) throw e;
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}
