// Reaching t.me and its picture servers from a server in Iran. The DNS there answers with a filter
// page's address (10.10.34.x), although Telegram's real addresses are reachable: the server's VPN
// (deploy/telegram-*.sh) carries Telegram's ranges. So an answer outside those ranges is not
// believed, and the known addresses are used. The certificate is still checked against the name.
import dns from "node:dns";
import https from "node:https";
import net from "node:net";
import { fetchRetry } from "./net-tuning.ts";

const ranges = new net.BlockList();
// core.telegram.org/resources/cidr.txt, the same as TG_NETS in deploy/telegram-*.sh
for (const n of ["91.105.192.0/23", "91.108.4.0/22", "91.108.8.0/22", "91.108.12.0/22", "91.108.16.0/22", "91.108.20.0/22", "91.108.56.0/22", "95.161.64.0/20", "149.154.160.0/20", "185.76.151.0/24"]) {
  const [ip, bits] = n.split("/");
  ranges.addSubnet(ip, Number(bits));
}
export const isTelegramIp = (ip: string) => net.isIPv4(ip) && ranges.check(ip);

const CDN: Record<string, string[]> = {
  1: ["149.154.175.204", "149.154.175.205"],
  2: ["149.154.167.99"],
  3: ["149.154.167.99"],
  4: ["149.154.164.24", "149.154.164.25", "149.154.165.133", "149.154.165.137"],
  5: ["149.154.171.236", "149.154.171.237"],
};

/** A Telegram host's known addresses; undefined for any other host. */
export function knownAddresses(host: string): string[] | undefined {
  if (/^(t|telegram)\.me$/.test(host)) return ["149.154.167.99"];
  return CDN[host.match(/^cdn(\d)\.(cdn-telegram\.org|telesco\.pe)$/)?.[1] ?? ""];
}

/** What DNS says when it is Telegram's own address, else the known ones. */
export async function telegramAddresses(host: string, resolve: (h: string) => Promise<string[]> = systemDns): Promise<string[]> {
  const real = (await resolve(host).catch(() => [])).filter(isTelegramIp);
  return real.length ? real : (knownAddresses(host) ?? []);
}
const systemDns = async (h: string) => (await dns.promises.lookup(h, { all: true, family: 4 })).map((a) => a.address);

type Options = { headers?: Record<string, string>; timeoutMs?: number };

export function getFrom(url: URL, address: string, { headers, timeoutMs = 25_000 }: Options, tls: https.RequestOptions = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const req = https.get(
      url,
      {
        headers,
        signal: AbortSignal.timeout(timeoutMs),
        agent: false,
        // The name stays in the request and the certificate check; only its address is given.
        lookup: (_h, o, cb) => (o.all ? cb(null, [{ address, family: 4 }]) : cb(null, address, 4)),
        ...tls,
      },
      (res) => {
        const parts: Buffer[] = [];
        res.on("data", (d) => parts.push(d));
        res.on("error", reject);
        res.on("end", () => {
          const status = res.statusCode ?? 502;
          resolve(new Response([204, 304].includes(status) ? null : new Uint8Array(Buffer.concat(parts)), { status, headers: res.headers.location ? { location: res.headers.location } : {} }));
        });
      },
    );
    req.on("error", reject);
  });
}

/** GET for t.me and Telegram's picture servers; any other address is fetched as usual. */
export async function telegramGet(url: string, options: Options = {}, hops = 0): Promise<Response> {
  const u = new URL(url);
  if (u.protocol !== "https:" || !knownAddresses(u.hostname)) return fetchRetry(url, { ...options, cache: "no-store" });
  const list = await telegramAddresses(u.hostname);
  let last: unknown;
  for (let i = 0; i < 3; i++) {
    try {
      const res = await getFrom(u, list[i % list.length], options);
      const to = res.headers.get("location");
      return to && hops < 3 ? telegramGet(new URL(to, u).href, options, hops + 1) : res;
    } catch (e) {
      last = e;
      if (i < 2) await new Promise((r) => setTimeout(r, i ? 3000 : 1000));
    }
  }
  throw last;
}
