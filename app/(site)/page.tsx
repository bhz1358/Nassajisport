import { getTr } from "@/lib/i18n/server";
import Link from "@/lib/i18n/client";
import { permanentRedirect } from "next/navigation";
import { AdSlot } from "./ad-slot";
import { TopSlider } from "./client";
import { FanClub } from "./fans/club";
import { FanTile, Lead, LiveStrip, MatchBar, NewsRow, ReadRow, ShortTable, VideoTile } from "./home";
import { SampleNotice, SectionHeader } from "./components";
import { getNews, getPublished, isSampleContent } from "@/lib/content";
import { FAN_CATEGORY } from "@/lib/fan-reports";
import { headerUrl } from "@/lib/form";
import { LANG_INFO } from "@/lib/i18n/config";
import { navPath } from "@/lib/nav-icons";
import { pickAd } from "@/lib/ads";
import { getSettings } from "@/lib/settings";
import { MIDNIGHT_CATEGORY, OPINION_CATEGORIES, PRESS_CATEGORY, VIDEO_CATEGORY } from "@/lib/site";
import type { Post } from "@/lib/types";
import type { Metadata } from "next";
import { ldJson, organization, shareMeta, siteOrigin } from "@/lib/seo-site";
import { HOME_TEAM } from "@/lib/site";

/** The home page: a title with the words people search for, and the site's canonical address. */
export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  const s = getSettings();
  const name = tr.x(s.title);
  const title = tr("{0} | اخبار نساجی مازندران، نتایج و جدول لیگ برتر", name);
  // The site's tagline alone (a few words) is too short for Google's snippet: the default follows it.
  const fallback =
    tr("آخرین اخبار باشگاه نساجی مازندران قائمشهر: نتایج زنده، جدول لیگ برتر، ترکیب و بازیکنان، گزارش بازی‌ها، مسابقهٔ پیش‌بینی و نمرهٔ هواداران.");
  const about = tr.x(s.description);
  const description = !about ? fallback : about.length < 80 ? tr("{0}؛ {1}", about, fallback) : about;
  return { title: { absolute: title }, description, alternates: tr.alt("/"), ...shareMeta({ tr, title, description, url: "/" }) };
}

/** WebSite (with the site search box in Google), the publisher, and the club. */
async function HomeJsonLd() {
  const tr = await getTr();
  const origin = await siteOrigin();
  const s = getSettings();
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      organization(origin),
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        url: `${origin}${tr.href("/")}`,
        name: tr.x(s.title),
        inLanguage: LANG_INFO[tr.lang].locale,
        publisher: { "@id": `${origin}/#organization` },
        potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${origin}${tr.href("/search/")}?q={search_term_string}` }, "query-input": "required name=search_term_string" },
      },
      { "@type": "SportsTeam", "@id": `${origin}/team/#team`, name: tr.x(HOME_TEAM), sport: "Soccer", url: `${origin}/team/`, location: { "@type": "Place", name: tr("قائمشهر، مازندران") } },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}

/** Stories in the slider at the top. */
const SLIDES = 6;

export default async function Home({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const tr = await getTr();
  const sp = await searchParams;
  // Old WordPress short links (/?p=123, /?page_id=123) → the post's own address.
  const wpId = Number(sp.p || sp.page_id);
  if (wpId) {
    const post = getPublished().find((x) => x.id === wpId);
    if (post) permanentRedirect(tr.href(headerUrl(post.path)));
  }
  const isSample = isSampleContent();
  // «روایات نیمه شب» has its own page; the home page is for news.
  const news = tr.posts(getNews().filter((p) => !p.categories.includes(MIDNIGHT_CATEGORY.slug)));

  // Each story appears once on the page: take() hands out posts that were not used yet.
  const used = new Set<number>();
  const take = (list: Post[], n: number) => {
    const out = list.filter((p) => !used.has(p.id)).slice(0, n);
    out.forEach((p) => used.add(p.id));
    return out;
  };
  const inCat = (...slugs: string[]) => news.filter((p) => p.categories.some((c) => slugs.includes(c)));

  // The top: the channel's newest posts (for two days), pinned stories, then the newest.
  const recent = Date.now() - 2 * 86_400_000;
  const fromChannel = news.filter((p) => p.createdBy === "telegram" && Date.parse(p.date) > recent).slice(0, SLIDES);
  const top = [...new Set([...fromChannel, ...news.filter((p) => p.sticky), ...news])];
  const slides = take(top, SLIDES);
  const beside = take(top, 3);
  // Fan reports, analysis and press conferences have a place of their own below.
  const reads = take(inCat(...OPINION_CATEGORIES, PRESS_CATEGORY), 3);
  const fanPosts = take(inCat(FAN_CATEGORY.slug), 4);
  // The rest in order of their date; more of them next to a tall ad, so the columns end together.
  const count = 8 + (pickAd(2) ? 4 : 0) + (pickAd(4) ? 8 : 0);
  const latest = take(news.filter((p) => !p.categories.includes(VIDEO_CATEGORY)), count);
  const videos = take(inCat(VIDEO_CATEGORY), 4);

  return (
    <>
      <HomeJsonLd />
      <h1 className="sr-only">{tr.rich("{0}: اخبار نساجی مازندران، نتایج زنده و جدول لیگ برتر", tr.x(getSettings().title))}</h1>
      <MatchBar />
      <LiveStrip />
      {slides.length > 0 && (
        <div className={`top-news${beside.length ? "" : " is-alone"}`}>
          <TopSlider>{slides.map((p, i) => <Lead key={p.id} post={p} first={i === 0} />)}</TopSlider>
          {beside.length > 0 && <ul className="nrows">{beside.map((p) => <NewsRow key={p.id} post={p} />)}</ul>}
        </div>
      )}
      <AdSlot slot={1} className="pbox-top" />
      {isSample && <SampleNotice>{tr("پیش‌نمایش با محتوای نمونه؛ با وارد کردن خروجی وردپرس، خبرهای واقعی جایگزین می‌شوند.")}</SampleNotice>}

      <div className="home-cols">
        {latest.length > 0 && (
          <section className="hsec" aria-labelledby="latest-title">
            <SectionHeader title={<span id="latest-title">{tr("آخرین خبرها")}</span>} href="/category/news/" />
            <ul className="nrows is-latest">{latest.map((p) => <NewsRow key={p.id} post={p} />)}</ul>
          </section>
        )}
        <aside>
          <section className="hsec" aria-labelledby="table-title">
            <SectionHeader title={<span id="table-title">{tr("جدول لیگ برتر")}</span>} href="/league/" />
            <ShortTable />
          </section>
          <AdSlot slot={2} />
          <AdSlot slot={4} />
        </aside>
      </div>

      <FanClub />
      <AdSlot slot={3} className="pbox-wide" />

      {videos.length > 0 && (
        <section className="hsec" aria-labelledby="media-title">
          <SectionHeader title={<span id="media-title">{tr("ویدیو")}</span>} href="/category/video/" />
          <div className="hrail">{videos.map((p) => <VideoTile key={p.id} post={p} />)}</div>
        </section>
      )}

      <div className={`home-pair${reads.length ? "" : " is-alone"}`}>
        <section className="hsec" aria-labelledby="fans-title">
          <SectionHeader title={<span id="fans-title">{tr("خبرنگار هوادار")}</span>} href={`/category/${FAN_CATEGORY.slug}/`} />
          <div className="hrail is-tall">
            {fanPosts.map((p) => <FanTile key={p.id} post={p} />)}
            <div className="fan-send">
              <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true"><path d={navPath("camera")} fill="currentColor" fillRule="evenodd" /></svg>
              <strong>{tr("گزارش خودت را بفرست")}</strong>
              <p>{tr("عکس یا ویدیو با نام خودت منتشر می‌شود")}</p>
              <Link href="/fan-reporter/" className="btn btn-line">{tr("ارسال گزارش")}</Link>
            </div>
          </div>
        </section>
        {reads.length > 0 && (
          <section className="hsec" aria-labelledby="reads-title">
            <SectionHeader title={<span id="reads-title">{tr("تحلیل و نشست خبری")}</span>} href="/category/review/" />
            <ul className="rrows">{reads.map((p) => <ReadRow key={p.id} post={p} />)}</ul>
          </section>
        )}
      </div>
    </>
  );
}
