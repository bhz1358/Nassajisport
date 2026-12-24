import fs from "node:fs";
import { headers } from "next/headers";
import Link from "next/link";
import { HeaderAutoHide, LiveRefresher, MainNav, TabBar } from "./client";
import { LiveButton } from "./components";
import { getLeague } from "@/lib/league";
import { maybeAutoSync } from "@/lib/league-sync";
import { liveSettings, maybeLiveSync } from "@/lib/live-sync";
import { maybeSeasonSync } from "@/lib/season-sync";
import { maybeTelegramSync } from "@/lib/telegram-sync";
import { liveWindowOpen } from "@/lib/live-scores";
import { getSettings, smallLogoUrl } from "@/lib/settings";
import { getMenus, isExternal } from "@/lib/menus";
import { FOUNDED } from "@/lib/site";
import { SocialIcons } from "./social";
import { AppInvite, JoinInvite, ServiceWorker } from "./pwa";
import { APK_FILE, APK_URL } from "@/lib/app-stats";
import { UserButton } from "./UserButton";
import { currentFan, isRegistered } from "@/lib/fans";
import { popupQuestion } from "@/lib/quiz";
import { QuizPopup } from "./quiz/QuizPopup";

/** The newest Android app version (android/app/build.gradle versionName). */
const LATEST_APP = [1, 4];

/** The header shows just the name: «پایگاه خبری تحلیلی نساجی اسپرت» → «نساجی اسپرت» (the full title stays for Google and tabs). */
const shortName = (title: string) => title.replace(/^\s*(پایگاه|سایت)\s+(خبری|تحلیلی|ورزشی|و|\s)+/, "").trim() || title;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  maybeAutoSync();
  maybeLiveSync();
  maybeSeasonSync();
  maybeTelegramSync();
  // Match time: visitors' pages pick up new scores on their own.
  const liveSet = liveSettings();
  const matchTime = liveSet.enabled && liveWindowOpen(getLeague(), { ...liveSet, lastSync: undefined });
  const settings = getSettings();
  const { ticketsUrl, social } = settings;
  const menus = getMenus();
  const fan = await currentFan();
  // Registered fans get today's quiz question as a pop-up, once a day.
  const quiz = fan && isRegistered(fan) ? popupQuestion(fan) : undefined;
  // Inside the Android app there is nothing to install; on other Android phones the
  // header button downloads the app file at once, elsewhere it opens the app page.
  const ua = (await headers()).get("user-agent") ?? "";
  const inApp = ua.includes("NassajiSportApp");
  // App versions older than LATEST_APP: offer the new version inside the app.
  const appVersion = ua.match(/NassajiSportApp\/(\d+)\.(\d+)/);
  const oldApp = !!appVersion && Number(appVersion[1]) * 1000 + Number(appVersion[2]) < LATEST_APP[0] * 1000 + LATEST_APP[1];
  const apk = fs.existsSync(APK_FILE) ? APK_URL : undefined;
  const appHref = apk && /Android/i.test(ua) ? apk : "/app/";

  return (
    <>
      <a href="#main" className="skip-link">
        رفتن به محتوا
      </a>
      <HeaderAutoHide />
      <header className="site-header">
        <div className="container">
          <div className="header-bar">
            <Link href="/" className="logo" aria-label={settings.title}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <span className="logo-mark">
                <img src={smallLogoUrl(settings)} alt="" className="logo-img" width={60} height={60} />
                <span className="logo-est">تأسیس {FOUNDED}</span>
              </span>
              <span className="logo-text">
                <strong>{shortName(settings.title)}</strong>
              </span>
            </Link>
            <MainNav items={menus.header} />
            <div className="header-actions">
              <LiveButton live={getLeague().fixtures.filter((f) => f.status === "live").length} />
              {ticketsUrl && (
                <a className="btn-outline btn-sm header-tickets" href={ticketsUrl} target="_blank" rel="noopener">
                  خرید بلیت
                </a>
              )}
              <SocialIcons links={social} className="header-social" max={4} />
              {!inApp && (
                <a href={appHref} className="icon-btn header-app" aria-label="دانلود اپلیکیشن" {...(appHref === apk ? { download: "" } : {})}>
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                    <rect x="6.5" y="2.5" width="11" height="19" rx="2.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M12 7v7m-3-3 3 3 3-3M10.5 18.5h3" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                  <span className="header-app-label">دانلود اپ</span>
                </a>
              )}
              <UserButton fan={fan ? { name: fan.name, avatar: fan.avatar } : null} />
              <Link href="/search/" className="icon-btn" aria-label="جست‌وجو">
                <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
                  <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="1.8" />
                  <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
              </Link>
            </div>
          </div>
        </div>
      </header>
      <main id="main" className="container main">
        {children}
      </main>
      <footer className="site-footer">
        <div className="container">
          <div className="footer-top">
            <div className="footer-brand">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={smallLogoUrl(settings)} alt="" width={64} height={64} loading="lazy" />
              <div>
                <strong>{settings.title}</strong>
                <p>{settings.description}</p>
              </div>
            </div>
            <nav className="footer-links" aria-label="بخش‌ها">
              {menus.footer.map((n, i) =>
                isExternal(n.href) ? (
                  <a key={i} href={n.href} target="_blank" rel="noopener">
                    {n.label}
                  </a>
                ) : (
                  <Link key={i} href={n.href}>
                    {n.label}
                  </Link>
                ),
              )}
            </nav>
            <SocialIcons links={social} className="footer-social" />
            <Link href="/app/" className="footer-app">📱 نصب اپلیکیشن نساجی اسپرت</Link>
          </div>
          <div className="footer-copy">
            <p>© {settings.title}. تمامی حقوق محفوظ است.</p>
            <p className="footer-credit">
              تیم طراحی و پشتیبانی{" "}
              <a href="https://behzadghodsi.ir" target="_blank" rel="noopener" dir="ltr">
                BehzadGhodsi.ir
              </a>
            </p>
          </div>
        </div>
      </footer>
      <TabBar ticketsUrl={ticketsUrl} />
      <ServiceWorker />
      {!fan && <JoinInvite />}
      {quiz && <QuizPopup {...quiz} />}
      {(!inApp || (oldApp && apk)) && <AppInvite apk={apk} update={inApp ? LATEST_APP.join(".") : undefined} />}
      {matchTime && <LiveRefresher every={Math.max(30, liveSet.every)} />}
    </>
  );
}
