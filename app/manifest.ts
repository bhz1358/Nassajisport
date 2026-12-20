import type { MetadataRoute } from "next";
import { getSettings } from "@/lib/settings";
import { resolveTheme } from "@/lib/themes";

export const dynamic = "force-dynamic";

/** The web app's manifest: what a phone needs to install the site as an app (PWA). */
export default function manifest(): MetadataRoute.Manifest {
  const s = getSettings();
  const short = s.title.replace(/^\s*(پایگاه|سایت)\s+(خبری|تحلیلی|ورزشی|و|\s)+/, "").trim() || s.title;
  return {
    id: "/",
    name: s.title,
    short_name: short,
    description: s.description,
    lang: "fa",
    dir: "rtl",
    start_url: "/?source=app",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#120507",
    theme_color: resolveTheme(s.theme).brand,
    categories: ["sports", "news"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "جدول لیگ", url: "/league/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "پیش‌بینی", url: "/predict/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "نمرهٔ هواداران", url: "/ratings/", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
