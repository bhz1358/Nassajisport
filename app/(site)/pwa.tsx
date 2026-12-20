"use client";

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
    return <p className="app-note">✅ اپلیکیشن نساجی اسپرت روی این گوشی نصب است و همین الان از آن استفاده می‌کنید.</p>;

  return (
    <div className="app-options">
      {apk && device !== "ios" && (
        <section className="panel app-option">
          <h2>📱 اپلیکیشن اندروید</h2>
          <p>فایل نصبی را دانلود کنید و باز کنید. اگر گوشی پرسید، اجازهٔ «نصب از این منبع» را بدهید.</p>
          <a className="btn btn-primary" href={apk} download>
            دانلود اپ اندروید
          </a>
        </section>
      )}
      <section className="panel app-option">
        <h2>🌐 وب‌اپلیکیشن {device === "ios" ? "(آیفون)" : ""}</h2>
        {done ? (
          <p>✅ نصب شد؛ آیکون نساجی اسپرت روی صفحهٔ گوشی است.</p>
        ) : device === "ios" ? (
          <ol className="app-steps">
            <li>این صفحه را در <b>Safari</b> باز کنید.</li>
            <li>دکمهٔ اشتراک‌گذاری <span aria-hidden>⎙</span> پایین صفحه را بزنید.</li>
            <li>
              گزینهٔ <b>Add to Home Screen</b> را بزنید و بعد <b>Add</b>.
            </li>
          </ol>
        ) : prompt ? (
          <>
            <p>بدون دانلود فایل، مستقیم از مرورگر نصب می‌شود و کم‌حجم است.</p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                await prompt.prompt();
                const { outcome } = await prompt.userChoice;
                if (outcome === "accepted") setDone(true);
                setPrompt(undefined);
              }}
            >
              نصب وب‌اپ
            </button>
          </>
        ) : (
          <p>در Chrome منوی ⋮ بالای صفحه را بزنید و «Install app» یا «Add to Home screen» را انتخاب کنید.</p>
        )}
      </section>
    </div>
  );
}
