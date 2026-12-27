"use client";

import { useSitePath, useTr } from "@/lib/i18n/client";
import { useEffect, useState } from "react";

/** A random id for this phone, kept on it, so installs and active phones can be counted. */
function deviceId() {
  try {
    let id = localStorage.getItem("ns-device");
    if (!id || !/^[a-f0-9]{32}$/.test(id)) {
      const b = crypto.getRandomValues(new Uint8Array(16));
      id = Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
      localStorage.setItem("ns-device", id);
    }
    return id;
  } catch {
    return undefined;
  }
}

function report(kind: "android" | "pwa" | "web", ev: "open" | "install" | "ping") {
  const id = deviceId();
  if (!id) return;
  const body = JSON.stringify({ id, kind, ev });
  try {
    if (navigator.sendBeacon?.("/go/app/", body)) return;
  } catch {}
  fetch("/go/app/", { method: "POST", body, keepalive: true }).catch(() => {});
}

/**
 * Registers the service worker (offline pages, files from the phone) once the page has
 * loaded, and tells the site when the app is opened or the web app installed.
 */
export function ServiceWorker() {
  useEffect(() => {
    const kind = /NassajiSportApp/.test(navigator.userAgent)
      ? "android"
      : matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone
        ? "pwa"
        : undefined;
    // Once per app start: the session ends when the app is closed.
    try {
      if (kind && !sessionStorage.getItem("ns-open")) {
        sessionStorage.setItem("ns-open", "1");
        report(kind, "open");
      }
    } catch {}
    const installed = () => report("pwa", "install");
    window.addEventListener("appinstalled", installed);
    // "Still here", once a minute while the page is on screen: the panel's online count.
    const ping = () => document.visibilityState === "visible" && report(kind ?? "web", "ping");
    ping();
    const timer = setInterval(ping, 60_000);
    document.addEventListener("visibilitychange", ping);
    return () => {
      window.removeEventListener("appinstalled", installed);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", ping);
    };
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator) || location.hostname === "localhost") return;
    const go = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
    if (document.readyState === "complete") go();
    else window.addEventListener("load", go, { once: true });
  }, []);
  return null;
}

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

/** Where the visitor is: inside the Android app, the installed web app, an iPhone, Android or a computer. */
function useDevice() {
  const [d, setD] = useState<"app" | "standalone" | "ios" | "android" | "desktop">();
  useEffect(() => {
    const ua = navigator.userAgent;
    if (/NassajiSportApp/.test(ua)) setD("app");
    else if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) setD("standalone");
    else if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) setD("ios");
    else if (/Android/.test(ua)) setD("android");
    else setD("desktop");
  }, []);
  return d;
}

/** The app page's install options for this device. */
export function InstallOptions({ apk }: { apk?: string }) {
  const tr = useTr();
  const device = useDevice();
  const [prompt, setPrompt] = useState<InstallEvent>();
  const [done, setDone] = useState(false);
  useEffect(() => {
    const on = (e: Event) => {
      e.preventDefault();
      setPrompt(e as InstallEvent);
    };
    const installed = () => setDone(true);
    window.addEventListener("beforeinstallprompt", on);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.removeEventListener("beforeinstallprompt", on);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  if (!device) return null;
  if (device === "app" || device === "standalone")
    return <p className="app-note">{tr("✅ اپلیکیشن نساجی اسپرت روی این گوشی نصب است و همین الان از آن استفاده می‌کنید.")}</p>;

  return (
    <div className="app-options">
      {apk && device !== "ios" && (
        <section className="panel app-option">
          <h2>{tr("📱 اپلیکیشن اندروید")}</h2>
          <p>{tr("فایل نصبی را دانلود کنید و باز کنید. اگر گوشی پرسید، اجازهٔ «نصب از این منبع» را بدهید.")}</p>
          <a className="btn btn-primary" href={apk} download>{tr("دانلود اپ اندروید")}</a>
        </section>
      )}
      <section className="panel app-option">
        <h2>{tr.rich("🌐 وب‌اپلیکیشن {0}", device === "ios" ? tr("(آیفون)") : "")}</h2>
        {done ? (
          <p>{tr("✅ نصب شد؛ آیکون نساجی اسپرت روی صفحهٔ گوشی است.")}</p>
        ) : device === "ios" ? (
          <ol className="app-steps">
            <li>{tr.rich("این صفحه را در {0} باز کنید.", <b>Safari</b>)}</li>
            <li>{tr.rich("دکمهٔ اشتراک‌گذاری {0} پایین صفحه را بزنید.", <span aria-hidden>⎙</span>)}</li>
            <li>{tr.rich("گزینهٔ {0} را بزنید و بعد {1}.", <b>Add to Home Screen</b>, <b>Add</b>)}</li>
          </ol>
        ) : prompt ? (
          <>
            <p>{tr("بدون دانلود فایل، مستقیم از مرورگر نصب می‌شود و کم‌حجم است.")}</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await prompt.prompt();
                const { outcome } = await prompt.userChoice;
                if (outcome === "accepted") setDone(true);
                setPrompt(undefined);
              }}
            >{tr("نصب وب‌اپ")}</button>
          </>
        ) : (
          <p>{tr("در Chrome منوی ⋮ بالای صفحه را بزنید و «Install app» یا «Add to Home screen» را انتخاب کنید.")}</p>
        )}
      </section>
    </div>
  );
}

const INVITE_KEY = "ns-app-invite";

/** One invitation card per page: the first that asks gets the turn. None in or around a voice room. */
function takeTurn() {
  const w = window as { __nsCard?: string };
  if (w.__nsCard === location.pathname || /^(\/(en|ar))?\/rooms\//.test(location.pathname) || document.documentElement.hasAttribute("data-voice")) return false;
  w.__nsCard = location.pathname;
  return true;
}
const DAY = 86_400_000;

/**
 * A card that asks visitors to install the app: a few seconds after the page opens, not
 * on the app page, and not again for a few days once closed (a month after "install").
 * `update` is the new version, offered inside an older Android app (asked anew for each version,
 * and ahead of the other cards). Inside an up-to-date app the layout does not render it; the installed web app skips it here.
 */
export function AppInvite({ apk, update }: { apk?: string; update?: string }) {
  const tr = useTr();
  const pathname = useSitePath();
  const device = useDevice();
  const [show, setShow] = useState(false);
  const [started, setStarted] = useState(false);
  const key = update ? `${INVITE_KEY}-update-${update}` : INVITE_KEY;
  useEffect(() => {
    if (!device || (!update && (device === "app" || device === "standalone" || pathname.startsWith("/app/")))) return;
    try {
      if (Number(localStorage.getItem(key) ?? 0) > Date.now()) return;
    } catch {
      return;
    }
    const t = setTimeout(() => takeTurn() && setShow(true), update ? 2500 : 6000);
    return () => clearTimeout(t);
  }, [device, pathname, key, update]);
  if (!show) return null;
  const later = (days: number) => {
    try {
      localStorage.setItem(key, String(Date.now() + days * DAY));
    } catch {}
  };
  const close = () => {
    later(3);
    setShow(false);
  };
  const direct = apk && (update || device === "android");
  return (
    <aside className="app-invite" role="dialog" aria-labelledby="app-invite-title">
      <button type="button" className="app-invite-x" aria-label={tr("بستن")} onClick={close}>
        ×
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/icons/icon-192.png" alt="" width={56} height={56} />
      <div className="app-invite-body">
        <strong id="app-invite-title">{update ? tr("نسخهٔ جدید اپ نساجی اسپرت") : tr("اپلیکیشن نساجی اسپرت")}</strong>
        {started ? (
          <p>{tr("دانلود شروع شد؛ فایل را از اعلان‌های گوشی باز کنید و «نصب» را بزنید.")}</p>
        ) : update ? (
          <p>{tr("نسخهٔ جدید سریع‌تر باز می‌شود و خبرهای فوری و یادآوری مسابقهٔ پیش‌بینی را به شکل اعلان روی گوشی می‌فرستد.")}</p>
        ) : (
          <p>{tr("اپلیکیشن را نصب کنید تا از اخبار لحظه‌ای نساجی باخبر شوید.")}</p>
        )}
        <div className="app-invite-actions">
          {started ? (
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShow(false)}>{tr("باشه")}</button>
          ) : (
            <>
              {direct ? (
                <a
                  className="btn btn-primary btn-sm"
                  href={apk}
                  download
                  onClick={() => {
                    later(30);
                    setStarted(true);
                  }}
                >
                  {update ? tr("دانلود نسخهٔ جدید") : tr("دانلود و نصب اپ")}
                </a>
              ) : (
                <a className="btn btn-primary btn-sm" href={tr.href("/app/")} onClick={() => later(30)}>{tr("نصب اپلیکیشن")}</a>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={close}>{tr("بعداً")}</button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}

const JOIN_KEY = "ns-join-invite";

/**
 * Visitors who are not members: join, and play the prediction game. Shown a few seconds
 * after the page opens (also inside the app), not on the sign-in and game pages, and not
 * again for 3 days once closed (a week after "join").
 */
export function JoinInvite() {
  const tr = useTr();
  const pathname = useSitePath();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (/^\/(predict|story)\//.test(pathname)) return;
    try {
      if (Number(localStorage.getItem(JOIN_KEY) ?? 0) > Date.now()) return;
    } catch {
      return;
    }
    const t = setTimeout(() => takeTurn() && setShow(true), 4000);
    return () => clearTimeout(t);
  }, [pathname]);
  if (!show) return null;
  const later = (days: number) => {
    try {
      localStorage.setItem(JOIN_KEY, String(Date.now() + days * DAY));
    } catch {}
  };
  const close = () => {
    later(3);
    setShow(false);
  };
  return (
    <div className="app-invite join-invite" role="dialog" aria-labelledby="join-invite-title">
      <button type="button" className="app-invite-x" aria-label={tr("بستن")} onClick={close}>
        ×
      </button>
      <span className="join-invite-icon" aria-hidden>
        🏆
      </span>
      <div className="app-invite-body">
        <strong id="join-invite-title">{tr("عضو سایت شوید و پیش‌بینی کنید")}</strong>
        <p>{tr("در مسابقهٔ پیش‌بینی نساجی اسپرت شرکت کنید. به‌زودی این بخش جوایز نفیسی خواهد داشت و تصویر نفرات برتر در استوری اینستاگرام منتشر می‌شود.")}</p>
        <div className="app-invite-actions">
          <a className="btn btn-primary btn-sm" href={tr.href(`/predict/login/?next=${encodeURIComponent("/predict/")}`)} onClick={() => later(7)}>{tr("ثبت‌نام رایگان")}</a>
          <button type="button" className="btn btn-ghost btn-sm" onClick={close}>{tr("بعداً")}</button>
        </div>
      </div>
    </div>
  );
}
