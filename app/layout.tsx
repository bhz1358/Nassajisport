import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import "./globals.css";
import { LANG_INFO } from "@/lib/i18n/config";
import { getTr } from "@/lib/i18n/server";
import { bannerUrl, getSettings, logoUrl } from "@/lib/settings";
import { resolveTheme, themeCss } from "@/lib/themes";

// Content is edited live in the admin panel, so every request reads the current data.
export const dynamic = "force-dynamic";

/**
 * Absolute base for image and canonical links in metadata: SITE_URL when set (the
 * domain, once the site is public), otherwise the address the visitor used.
 */
async function siteBase(): Promise<URL | undefined> {
  try {
    if (process.env.SITE_URL) return new URL(process.env.SITE_URL);
    const h = await headers();
    const host = h.get("x-forwarded-host") ?? h.get("host");
    if (!host || !/^[a-z0-9.:-]+$/i.test(host)) return undefined;
    return new URL(`${h.get("x-forwarded-proto") === "https" ? "https" : "http"}://${host}`);
  } catch {
    return undefined;
  }
}

export async function generateMetadata(): Promise<Metadata> {
  const saved = getSettings();
  const tr = await getTr();
  const s = { ...saved, title: tr.x(saved.title), description: tr.x(saved.description) };
  const share = bannerUrl(s) || logoUrl(s);
  const google = process.env.GOOGLE_SITE_VERIFICATION?.trim();
  const bing = process.env.BING_SITE_VERIFICATION?.trim();
  return {
    metadataBase: await siteBase(),
    title: { default: s.title, template: `%s | ${s.title}` },
    description: s.description,
    applicationName: s.title,
    icons: { icon: "/favicon.png", apple: "/apple-touch-icon.png" },
    // Defaults for every page (a page's own title, text and picture replace them).
    openGraph: { type: "website", siteName: s.title, locale: LANG_INFO[tr.lang].og, title: s.title, description: s.description, ...(share ? { images: [{ url: share, alt: s.title }] } : {}) },
    twitter: { card: "summary_large_image", title: s.title, description: s.description, ...(share ? { images: [share] } : {}) },
    // Big picture previews and full snippets in Google (search, Discover, News).
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1, "max-video-preview": -1 } },
    ...(google || bing ? { verification: { ...(google ? { google } : {}), ...(bing ? { other: { "msvalidate.01": bing } } : {}) } } : {}),
    formatDetection: { telephone: false },
  };
}

export function generateViewport(): Viewport {
  return { themeColor: resolveTheme(getSettings().theme).brand };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { theme } = getSettings();
  const tr = await getTr();
  const { brand, accent } = resolveTheme(theme);
  return (
    <html lang={tr.lang} dir={tr.dir} data-mode={theme.mode === "auto" ? undefined : theme.mode}>
      <head>
        <link rel="preload" href="/fonts/vazirmatn/Vazirmatn-fa.woff2" as="font" type="font/woff2" crossOrigin="anonymous" />
        {/* html:root outranks the defaults in globals.css whatever order the styles load in. */}
        <style dangerouslySetInnerHTML={{ __html: themeCss(brand, accent).replace(":root", "html:root") }} />
        {/* The news feed, for readers and Google News (kept out of metadata: a page's own alternates would replace it). */}
        <link rel="alternate" type="application/rss+xml" title={tr.x(getSettings().title)} href="/feed/" />
      </head>
      <body>{children}</body>
    </html>
  );
}
