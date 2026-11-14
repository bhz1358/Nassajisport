// Telegram relay for a server that can't reach api.telegram.org (servers in Iran).
// Runs as a free Cloudflare Worker outside Iran; the site sends its bot requests here instead.
//
// Setup (Cloudflare dashboard → Workers & Pages → Create → Worker → "Edit code"):
//   1. Paste this file and Deploy.
//   2. Settings → Variables: ALLOWED_BOT_IDS = the bots' numeric ids, comma-separated (the part of
//      a bot token before ":"), e.g. 5081403216. Other bots get 403, so this isn't an open relay.
//   3. On the server, in /etc/nassaji.env:  TELEGRAM_API=https://<worker address>
//      then: systemctl restart nassaji
// The worker keeps nothing: each request is passed to Telegram and the answer back.

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // /bot<id>:<secret>/<method>  or  /file/bot<id>:<secret>/<path>
    const m = url.pathname.match(/^\/(?:file\/)?bot(\d+):[A-Za-z0-9_-]+\//);
    if (!m) return new Response("Not found", { status: 404 });
    const allowed = String(env.ALLOWED_BOT_IDS || "").split(/[\s,]+/).filter(Boolean);
    if (!allowed.includes(m[1])) return new Response("Forbidden", { status: 403 });
    const target = "https://api.telegram.org" + url.pathname + url.search;
    const init = { method: request.method, headers: { "content-type": request.headers.get("content-type") || "application/json" } };
    if (request.method !== "GET" && request.method !== "HEAD") init.body = await request.arrayBuffer();
    const res = await fetch(target, init);
    return new Response(res.body, { status: res.status, headers: { "content-type": res.headers.get("content-type") || "application/json" } });
  },
};
