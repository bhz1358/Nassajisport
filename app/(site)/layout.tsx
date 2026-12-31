import { clientMessages, getTr } from "@/lib/i18n/server";
import fs from "node:fs";
import { headers } from "next/headers";
import Link, { I18nProvider } from "@/lib/i18n/client";
import { navIcon, navPath } from "@/lib/nav-icons";
import { FAN_PATHS, HeaderAutoHide, LiveRefresher, MainNav, TabBar } from "./client";
import { MoreMenu, type MoreItem } from "./more-menu";
import { getLeague } from "@/lib/league";
import { maybeAutoSync } from "@/lib/league-sync";
import { liveSettings, maybeLiveSync } from "@/lib/live-sync";
import { maybeSeasonSync } from "@/lib/season-sync";
import { maybeTelegramSync } from "@/lib/telegram-sync";
import { liveWindowOpen } from "@/lib/live-scores";
import { getSettings, smallLogoUrl } from "@/lib/settings";
import { getMenus, isExternal, splitMenu } from "@/lib/menus";
import { FOUNDED } from "@/lib/site";
import { LangLinks, LangSwitch } from "./LangSwitch";
import { SocialIcons } from "./social";
import { WhatsAppButton } from "./whatsapp";
import { AppInvite, JoinInvite, ServiceWorker } from "./pwa";
import { APK_FILE, APK_URL } from "@/lib/app-stats";
import { UserButton } from "./UserButton";
import { currentFan, isRegistered } from "@/lib/fans";
import { popupQuestion } from "@/lib/quiz";
import { QuizPopup } from "./quiz/QuizPopup";
import { VoiceBar } from "./rooms/VoiceBar";
import { voiceOn } from "@/lib/voice";
import { canSeeShop } from "@/lib/shop";
import { VOICE_NAME } from "@/lib/voice-rules";

/** The e-namad trust seal, exactly as enamad.ir gave it: it must not be changed. */
const ENAMAD = `<a referrerpolicy='origin' target='_blank' href='https://trustseal.enamad.ir/?id=9523755&Code=cXCLstArM3F3pMsgbFsU42BFfOt1e1hG'><img referrerpolicy='origin' src='https://trustseal.enamad.ir/logo.aspx?id=9523755&Code=cXCLstArM3F3pMsgbFsU42BFfOt1e1hG' alt='' style='cursor:pointer' code='cXCLstArM3F3pMsgbFsU42BFfOt1e1hG'></a>`;

/** The newest Android app version (android/app/build.gradle versionName). */
const LATEST_APP = [1, 6];

/** The header shows just the name: «پایگاه خبری تحلیلی نساجی اسپرت» → «نساجی اسپرت» (the full title stays for Google and tabs). */
const shortName = (title: string) => title.replace(/^\s*(پایگاه|سایت)\s+(خبری|تحلیلی|ورزشی|و|\s)+/, "").trim() || title;

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const tr = await getTr();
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
  const appHref = apk && /Android/i.test(ua) ? apk : tr.href("/app/");
  const live = getLeague().fixtures.filter((f) => f.status === "live").length;
  const { main, more } = splitMenu(menus.header);
  // «بیشتر»: what the header (wide screens) or the bottom menu (phones) has no room for.
  const inTabs = ["/", "/category/news/", "/league/", "/fans/"];
  const moreItems: MoreItem[] = [
    ...main.filter((m) => m.href && !inTabs.includes(m.href)).map((m) => ({ ...m, only: "phone" as const })),
    ...main.flatMap((m) => m.children ?? []).map((m) => ({ ...m, only: "phone" as const })),
    ...more,
    ...[{ label: tr("پیش‌بینی"), href: "/predict/" }, { label: tr("نمره به بازیکنان"), href: "/ratings/" }].filter((m) => !more.some((x) => x.href === m.href)),
  ].map(({ label, href, ...m }) => ({ label: tr.x(label), href, icon: navIcon({ label, href }), ...("only" in m ? { only: m.only as "phone" } : {}) }));
  // Only once the sound server is set up (deploy/voice.sh) and the section is on.
  const voice = voiceOn();
  if (voice) moreItems.unshift({ label: tr("{0} (اتاق صوتی)", tr(VOICE_NAME)), href: "/rooms/", icon: navPath("cafe") });
  if (await canSeeShop()) moreItems.unshift({ label: tr("فروشگاه"), href: "/shop/", icon: navPath("bag") });
  if (ticketsUrl) moreItems.push({ label: tr("خرید بلیت"), href: ticketsUrl, icon: navPath("link") });
  if (!inApp) moreItems.push({ label: tr("دانلود اپلیکیشن"), href: appHref === apk ? apk! : "/app/", icon: navPath("app"), download: appHref === apk });

  return (
    <I18nProvider lang={tr.lang} messages={clientMessages(tr.lang)}>
      <a href="#main" className="skip-link">{tr("رفتن به محتوا")}</a>
      <HeaderAutoHide />
      <header className="site-header">
        <div className="container hbar">
          <Link href="/" className="brand" aria-label={tr.x(settings.title)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={smallLogoUrl(settings)} alt="" width={52} height={52} />
            <span>
              <strong>{shortName(tr.x(settings.title))}</strong>
              <small>{tr.rich("تأسیس {0}", tr(FOUNDED))}</small>
            </span>
          </Link>
          <MainNav items={[...main.map((m) => ({ ...m, icon: navIcon(m), label: tr.x(m.label), ...(m.children ? { children: m.children.map((c) => ({ ...c, label: tr.x(c.label) })) } : {}) })), { label: tr("هواداران"), href: "/fans/", icon: navPath("fans"), also: FAN_PATHS }]} />
          <div className="hacts">
            {live > 0 && (
              <Link href="/league/#schedule" className="live-pill" title={tr("{0} بازی در جریان است", tr.num(live))}>
                <span className="live-dot" aria-hidden="true" /> {tr("زنده")}
              </Link>
            )}
            <LangSwitch />
            <Link href="/search/" className="icon-btn" aria-label={tr("جست‌وجو")}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
                <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </Link>
            <UserButton fan={fan ? { name: fan.name, avatar: fan.avatar } : null} />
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
                <strong>{tr.x(settings.title)}</strong>
                <p>{tr.x(settings.description)}</p>
              </div>
            </div>
            <nav className="footer-links" aria-label={tr("بخش‌ها")}>
              {menus.footer.map((n, i) =>
                isExternal(n.href) ? (
                  <a key={i} href={n.href} target="_blank" rel="noopener">
                    {tr.x(n.label)}
                  </a>
                ) : (
                  <Link key={i} href={n.href}>
                    {tr.x(n.label)}
                  </Link>
                ),
              )}
            </nav>
            <LangLinks />
            <SocialIcons links={social} className="footer-social" />
            <Link href="/app/" className="footer-app">{tr("📱 نصب اپلیکیشن نساجی اسپرت")}</Link>
            <figure className="footer-seal">
              <div dangerouslySetInnerHTML={{ __html: ENAMAD }} />
              <figcaption>{tr("نماد اعتماد الکترونیکی")}</figcaption>
            </figure>
          </div>
          <div className="footer-copy">
            <p>{tr.rich("© {0}. تمامی حقوق محفوظ است.", tr.x(settings.title))}</p>
            <p className="footer-credit">{tr.rich("تیم طراحی و پشتیبانی {0}", <a href="https://behzadghodsi.ir" target="_blank" rel="noopener" dir="ltr">
                BehzadGhodsi.ir
              </a>)}</p>
          </div>
        </div>
      </footer>
      {voice && <VoiceBar />}
      <WhatsAppButton />
      <TabBar />
      <MoreMenu items={moreItems} />
      <ServiceWorker />
      {!fan && <JoinInvite />}
      {quiz && <QuizPopup q={tr.x(quiz.q)} options={quiz.options.map((o) => ({ ...o, text: tr.x(o.text) }))} />}
      {(!inApp || (oldApp && apk)) && <AppInvite apk={apk} update={inApp ? LATEST_APP.join(".") : undefined} />}
      {matchTime && <LiveRefresher every={Math.max(30, liveSet.every)} />}
    </I18nProvider>
  );
}
