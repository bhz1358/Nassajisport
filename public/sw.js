// Service worker of the installed web app (PWA): the site keeps opening without a connection
// (pages read before, the "offline" page otherwise), and its files load from the phone.
const VERSION = "v1";
/** A slow connection: after this long, a page read before is shown from the phone (and updated). */
const SLOW_MS = 3500;
const STATIC = `static-${VERSION}`; // build files, fonts, icons, crests: never change under the same name
const MEDIA = `media-${VERSION}`; // uploaded photos
const PAGES = `pages-${VERSION}`; // pages read, for reading again offline
const OFFLINE = "/offline.html";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.add(new Request(OFFLINE, { cache: "reload" }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC, MEDIA, PAGES].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Keeps a cache to its newest `max` entries. */
async function trim(name, max) {
  const c = await caches.open(name);
  const keys = await c.keys();
  for (const k of keys.slice(0, Math.max(0, keys.length - max))) await c.delete(k);
}

async function cacheFirst(req) {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) (await caches.open(STATIC)).put(req, res.clone());
  return res;
}

async function staleWhileRevalidate(req) {
  const c = await caches.open(MEDIA);
  const hit = await c.match(req);
  const fresh = fetch(req)
    .then((res) => {
      if (res.ok) c.put(req, res.clone()).then(() => trim(MEDIA, 150));
      return res;
    })
    .catch(() => hit);
  return hit || fresh;
}

async function page(req) {
  const net = fetch(req).then(async (res) => {
    // Every page is rendered fresh (no-store), but a copy stays on this phone for reading offline.
    if (res.ok && res.type === "basic" && !res.redirected) {
      const c = await caches.open(PAGES);
      c.put(req, res.clone()).then(() => trim(PAGES, 40));
    }
    return res;
  });
  const hit = await caches.match(req);
  if (!hit) return net.catch(async () => (await caches.match(OFFLINE)) || Response.error());
  // A copy is on the phone: the fresh page if it comes in time, else the copy (the fresh one
  // still lands in the cache for next time, and live parts of the page refresh themselves).
  const slow = new Promise((r) => setTimeout(() => r(hit), SLOW_MS));
  return Promise.race([net.catch(() => hit), slow]);
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  const p = url.pathname;
  // Panel, sign-in, ad clicks, live data and Next's page data: always from the server.
  if (/^\/(?:(?:en|ar)\/)?(admin|panel|go|download|predict\/login|predict\/me|story)\//.test(p) || req.headers.has("RSC") || url.searchParams.has("_rsc")) return;
  if (req.mode === "navigate") return e.respondWith(page(req));
  if (/^\/(_next\/static|fonts|icons|teams)\//.test(p) || p === "/logo.webp" || p === "/favicon.png") return e.respondWith(cacheFirst(req));
  if (/^\/(uploads|banners)\//.test(p) && req.destination === "image") return e.respondWith(staleWhileRevalidate(req));
});
