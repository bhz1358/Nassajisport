import Link from "next/link";
import { permanentRedirect } from "next/navigation";
import { AdSlot } from "./ad-slot";
import { FitToColumn, HeroSlider, MediaRail, type HeroSlide } from "./client";
import { LiveNow, WeekSchedule } from "./week-schedule";
import { HomeBanner } from "./HomeBanner";
import { PredictBox } from "./predict/PredictBox";
import { TopFans } from "./predict/TopFans";
import { BestPlayerBox } from "./ratings/BestPlayerBox";
import { FanReporterBox } from "./fan-reporter/box";
import { QuizBox } from "./quiz/QuizBox";
import {
  BreakingBar,
  NewsCard,
  NextMatchCard,
  OpinionCard,
  QuoteCard,
  SampleNotice,
  SectionHeader,
  HomeStandings,
  StoryRow,
  VideoCard,
} from "./components";
import { categoryName, getNews, getPublished, isSampleContent } from "@/lib/content";
import { FAN_CATEGORY } from "@/lib/fan-reports";
import { getLeague, getNextClubMatch } from "@/lib/league";
import { postImage } from "@/lib/images";
import { getSettings, smallLogoUrl } from "@/lib/settings";
import { OPINION_CATEGORIES, PRESS_CATEGORY, VIDEO_CATEGORY } from "@/lib/site";
import type { Post } from "@/lib/types";
import type { Metadata } from "next";
import { ldJson, organization, shareMeta, siteOrigin } from "@/lib/seo-site";
import { HOME_TEAM } from "@/lib/site";

/** The home page: a title with the words people search for, and the site's canonical address. */
export async function generateMetadata(): Promise<Metadata> {
  const s = getSettings();
  const title = `${s.title} | اخبار نساجی مازندران، نتایج و جدول لیگ برتر`;
  // The site's tagline alone (a few words) is too short for Google's snippet: the default follows it.
  const fallback =
    "آخرین اخبار باشگاه نساجی مازندران قائمشهر: نتایج زنده، جدول لیگ برتر، ترکیب و بازیکنان، گزارش بازی‌ها، مسابقهٔ پیش‌بینی و نمرهٔ هواداران.";
  const description = !s.description ? fallback : s.description.length < 80 ? `${s.description}؛ ${fallback}` : s.description;
  return { title: { absolute: title }, description, alternates: { canonical: "/" }, ...shareMeta({ title, description, url: "/" }) };
}

/** WebSite (with the site search box in Google), the publisher, and the club. */
async function HomeJsonLd() {
  const origin = await siteOrigin();
  const s = getSettings();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      organization(origin),
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: `${origin}/`,
        name: s.title,
        inLanguage: "fa-IR",
        publisher: { "@id": `${origin}/#organization` },
        potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${origin}/search/?q={search_term_string}` }, "query-input": "required name=search_term_string" },
      },
      { "@type": "SportsTeam", "@id": `${origin}/team/#team`, name: HOME_TEAM, sport: "Soccer", url: `${origin}/team/`, location: { "@type": "Place", name: "قائمشهر، مازندران" } },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  // Old WordPress short links (/?p=123, /?page_id=123) → the post's own address.
  const wpId = Number(sp.p || sp.page_id);
  if (wpId) {
    const post = getPublished().find((x) => x.id === wpId);
    if (post) permanentRedirect(post.path);
  }
  const week = Number(sp.week) || undefined;
  const isSample = isSampleContent();
  const news = getNews();
  const league = getLeague();
  const logo = smallLogoUrl(getSettings());

  // Each story appears once on the page: take() hands out posts that were not used yet.
  const used = new Set<number>();
  const take = (list: Post[], n: number) => {
    const out: Post[] = [];
    for (const p of list) {
      if (out.length >= n) break;
      if (used.has(p.id)) continue;
      used.add(p.id);
      out.push(p);
    }
    return out;
  };
  const inCat = (...slugs: string[]) => news.filter((p) => p.categories.some((c) => slugs.includes(c)));

  // Daily news: the newest stories in order of their date, even when the slider shows them too.
  const notVideo = news.filter((p) => !p.categories.includes(VIDEO_CATEGORY));
  const daily = take(notVideo, 5);
  // More news under the cards; FitToColumn shows as many as fit beside the sidebar.
  const dailyMore = take(notVideo, 24);
  const heroPosts = [...news.filter((p) => p.sticky), ...news].filter((p, i, all) => all.indexOf(p) === i).slice(0, 5);
  heroPosts.forEach((p) => used.add(p.id));
  const slides: HeroSlide[] = heroPosts.map((p) => ({
    id: p.id,
    path: p.path,
    title: p.title,
    excerpt: p.excerpt,
    kicker: categoryName(p.categories[0] ?? "") || "خبر ویژه",
    image: postImage(p),
    isVideo: p.categories.includes(VIDEO_CATEGORY),
  }));
  const breaking = news.slice(0, 6);
  const videos = take(inCat(VIDEO_CATEGORY), 8);
  const opinions = take(inCat(...OPINION_CATEGORIES), 3);
  const fanPosts = inCat(FAN_CATEGORY.slug).slice(0, 5);
  const press = take(inCat(PRESS_CATEGORY), 2);
  const more = take(news, 6);

  const nextMatch = getNextClubMatch(league);

  return (
    <>
      <HomeJsonLd />
      <h1 className="sr-only">{getSettings().title}: اخبار نساجی مازندران، نتایج زنده و جدول لیگ برتر</h1>
      <LiveNow fixtures={league.fixtures} />
      <HomeBanner />
      <HeroSlider slides={slides} logo={logo} />
      <BreakingBar posts={breaking} />
      <AdSlot slot={1} className="pbox-top" />

      {isSample && <SampleNotice>پیش‌نمایش با محتوای نمونه؛ با وارد کردن خروجی وردپرس، خبرهای واقعی جایگزین می‌شوند.</SampleNotice>}

      <div className="home-main">
        <section aria-labelledby="daily-title">
          <SectionHeader title={<span id="daily-title">اخبار روزانه</span>} href="/category/news/" />
          <div className="daily-grid">
            {daily.map((p, i) => (
              <NewsCard key={p.id} post={p} withImage featured={i === 0} />
            ))}
          </div>
          {dailyMore.length > 0 && (
            <FitToColumn target=".home-side" mobileCount={6} className="daily-more">
              {dailyMore.map((p) => (
                <StoryRow key={p.id} post={p} />
              ))}
            </FitToColumn>
          )}
        </section>

        <aside className="home-side">
          <NextMatchCard f={nextMatch} />
          <PredictBox />
          <QuizBox />
          <BestPlayerBox />
          <TopFans />
          <FanReporterBox />
          <AdSlot slot={2} />
          {league.fixtures.some((f) => f.round) && (
            <div className="panel" id="home-weeks">
              <SectionHeader title="دیدارهای هفته" href="/league/#schedule" />
              <WeekSchedule
                fixtures={league.fixtures}
                week={week}
                totalWeeks={Math.max(0, (league.standings.length - 1) * 2)}
                basePath="/"
                anchor="home-weeks"
                compact
              />
            </div>
          )}
          <div className="panel">
            <SectionHeader title="جدول رده‌بندی لیگ" href="/league/" />
            <HomeStandings rows={league.standings} />
          </div>
          <AdSlot slot={4} className="pbox-sticky" />
        </aside>
      </div>

      <AdSlot slot={3} className="pbox-wide" />

      {videos.length > 0 && (
        <section className="block" aria-labelledby="media-title">
          <SectionHeader title={<span id="media-title">چندرسانه‌ای</span>} href="/category/video/" />
          <MediaRail label="ویدیوها">
            {videos.map((p) => (
              <VideoCard key={p.id} post={p} />
            ))}
          </MediaRail>
        </section>
      )}

      {fanPosts.length > 0 && (
        <section className="block" aria-labelledby="fans-title">
          <SectionHeader title={<span id="fans-title">📸 خبرنگار هوادار</span>} href={`/category/${FAN_CATEGORY.slug}/`} />
          <div className="fan-reporter-posts">
            {fanPosts.map((p) => (
              <NewsCard key={p.id} post={p} withImage />
            ))}
          </div>
        </section>
      )}

      {opinions.length > 0 && (
        <section className="block">
          <SectionHeader title="تحلیل و یادداشت" href="/category/review/" />
          <div className="rail rail-3">
            {opinions.map((p) => (
              <OpinionCard key={p.id} post={p} />
            ))}
          </div>
        </section>
      )}

      <div className="split block">
        <section>
          <SectionHeader title="اخبار بیشتر" href="/category/news/" />
          <div className="rows">
            {more.map((p) => (
              <StoryRow key={p.id} post={p} />
            ))}
          </div>
        </section>
        <aside className="side-stack">
          {press.length > 0 && (
            <div className="panel">
              <SectionHeader title="نشست خبری" href="/category/press-conference/" />
              <div className="quotes">
                {press.map((p) => (
                  <QuoteCard key={p.id} post={p} />
                ))}
              </div>
            </div>
          )}
          <Link href="/team/" className="team-cta">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="" width={56} height={56} />
            <span>
              <strong>تیم نساجی مازندران</strong>
              <small>ترکیب، بازیکنان و کادر فنی</small>
            </span>
            <span aria-hidden="true">←</span>
          </Link>
        </aside>
      </div>
    </>
  );
}
