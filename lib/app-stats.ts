import path from "node:path";
import { readStore, writeStore } from "./store.ts";

// Counts for the Android app and the installed web app (PWA): APK downloads, new
// installs (a phone's first open), opens and active phones per day. Phones are known
// only by a random id the app keeps on the phone; nothing about the person is stored.

/** The Android app file, kept in the repository and served by /download/nassajisport.apk. */
export const APK_FILE = path.join(process.cwd(), "app-files", "nassajisport.apk");
export const APK_URL = "/download/nassajisport.apk";

export type AppKind = "android" | "pwa";

/** One Tehran day. a/p: Android app / web app. */
export type AppDay = {
  dl: number; // APK downloads
  newA: number; // phones that opened the Android app for the first time
  newP: number;
  pwaInstall: number; // "install web app" accepted in the browser
  actA: number; // phones that opened the app at least once that day
  actP: number;
  openA: number; // times the app was opened
  openP: number;
};
type Device = { k: AppKind; f: number; l: number; o: number }; // kind, first seen, last seen, opens
type AppStats = { days: Record<string, AppDay>; devices: Record<string, Device> };

const STORE = "app-stats";
const KEEP_DAYS = 400;
const FORGET_AFTER = 365 * 86_400_000;
const MAX_DEVICES = 100_000;

export const tehranDay = (t: number) => new Date(t).toLocaleDateString("en-CA", { timeZone: "Asia/Tehran" });
const emptyDay = (): AppDay => ({ dl: 0, newA: 0, newP: 0, pwaInstall: 0, actA: 0, actP: 0, openA: 0, openP: 0 });
const load = () => readStore<AppStats>(STORE, () => ({ days: {}, devices: {} }));

export type AppEvent = { type: "download" } | { type: "open" | "install"; id: string; kind: AppKind };

/** Applies events to the counts (pure, so it can be tested). */
export function applyEvents(stats: AppStats, events: { e: AppEvent; t: number }[]): AppStats {
  const days = { ...stats.days };
  const devices = { ...stats.devices };
  let count = Object.keys(devices).length;
  const day = (t: number) => (days[tehranDay(t)] = { ...emptyDay(), ...days[tehranDay(t)] });
  for (const { e, t } of events) {
    const d = day(t);
    if (e.type === "download") {
      d.dl++;
      continue;
    }
    if (e.type === "install") {
      d.pwaInstall++;
      continue;
    }
    const a = e.kind === "android";
    const dev = devices[e.id];
    if (!dev) {
      if (count >= MAX_DEVICES) continue;
      count++;
      devices[e.id] = { k: e.kind, f: t, l: t, o: 1 };
      if (a) d.newA++;
      else d.newP++;
    } else {
      if (tehranDay(dev.l) === tehranDay(t)) {
        devices[e.id] = { ...dev, l: Math.max(dev.l, t), o: dev.o + 1 };
        if (a) d.openA++;
        else d.openP++;
        continue;
      }
      devices[e.id] = { ...dev, k: e.kind, l: Math.max(dev.l, t), o: dev.o + 1 };
    }
    if (a) d.actA++, d.openA++;
    else d.actP++, d.openP++;
  }
  // Forget old days and phones that have not opened the app for a year.
  const now = events.length ? events[events.length - 1].t : Date.now();
  const cutDay = tehranDay(now - KEEP_DAYS * 86_400_000);
  for (const k of Object.keys(days)) if (k < cutDay) delete days[k];
  for (const [id, dev] of Object.entries(devices)) if (now - dev.l > FORGET_AFTER) delete devices[id];
  return { days, devices };
}

// Opens come with every app start, so they wait in memory and are written once a
// minute. Downloads are few and written right away (like ad clicks).
// Kept on globalThis: the beacon route and the panel pages are separate bundles, each
// with its own copy of this module, but they run in the same server process.
type Shared = { pending: { e: AppEvent; t: number }[]; online: Map<string, { k: OnlineKind; t: number }>; timer?: NodeJS.Timeout };
const g = globalThis as { __nsAppStats?: Shared };
const shared: Shared = (g.__nsAppStats ??= { pending: [], online: new Map() });
const pending = shared.pending;

export function flushAppStats() {
  shared.timer = undefined;
  if (!pending.length) return;
  const events = pending.splice(0);
  writeStore(STORE, applyEvents(load(), events));
}

export function countAppEvent(e: AppEvent) {
  if (e.type === "download") {
    writeStore(STORE, applyEvents(load(), [...pending.splice(0), { e, t: Date.now() }]));
    return;
  }
  pending.push({ e, t: Date.now() });
  if (pending.length > 500) return flushAppStats();
  if (!shared.timer) {
    shared.timer = setTimeout(flushAppStats, 60_000);
    shared.timer.unref?.();
  }
}

// Who has the site or app open right now: every open page says so once a minute. Kept
// only in memory; a restart starts from zero and fills again within a minute.
export type OnlineKind = AppKind | "web";
export const ONLINE_WINDOW = 3 * 60_000;
const online = shared.online;

export function seenOnline(id: string, kind: OnlineKind, now = Date.now()) {
  online.set(id, { k: kind, t: now });
  if (online.size > 20_000) onlineNow(now);
}

/** Phones and computers seen in the last few minutes, by kind. */
export function onlineNow(now = Date.now()) {
  const n = { android: 0, pwa: 0, web: 0 };
  for (const [id, v] of online) {
    if (now - v.t > ONLINE_WINDOW) online.delete(id);
    else n[v.k]++;
  }
  return { ...n, total: n.android + n.pwa + n.web };
}

export type AppSummary = {
  downloads: { total: number; today: number; week: number };
  installs: { android: number; pwa: number };
  active: Record<"day" | "week" | "month", { android: number; pwa: number }>;
  days: (AppDay & { day: string })[];
};

/** What the panel shows: totals, active phones and the last `n` days. */
export function summarize(stats: AppStats, now = Date.now(), n = 14): AppSummary {
  const today = tehranDay(now);
  const sinceDay = (k: number) => tehranDay(now - (k - 1) * 86_400_000);
  const all = Object.entries(stats.days);
  const dl = (from: string) => all.filter(([d]) => d >= from).reduce((s, [, v]) => s + v.dl, 0);
  const devs = Object.values(stats.devices);
  const active = (k: number) => {
    const from = sinceDay(k);
    const seen = devs.filter((d) => tehranDay(d.l) >= from);
    return { android: seen.filter((d) => d.k === "android").length, pwa: seen.filter((d) => d.k === "pwa").length };
  };
  const days = Array.from({ length: n }, (_, i) => {
    const day = tehranDay(now - i * 86_400_000);
    return { day, ...emptyDay(), ...stats.days[day] };
  });
  return {
    downloads: { total: dl(""), today: dl(today), week: dl(sinceDay(7)) },
    installs: { android: devs.filter((d) => d.k === "android").length, pwa: devs.filter((d) => d.k === "pwa").length },
    active: { day: active(1), week: active(7), month: active(30) },
    days,
  };
}

/** Saved counts plus what has not been written out yet. */
export const getAppSummary = (now = Date.now()) => summarize(applyEvents(load(), [...pending]), now);
