import { getTr } from "@/lib/i18n/server";
import { FanReporterBox } from "../fan-reporter/box";
import type { Metadata } from "next";
import { AdSlot } from "../ad-slot";
import Link from "@/lib/i18n/client";
import { notFound } from "next/navigation";
import { ReadingProgress, ShareBar } from "../client";
import { Comments } from "../Comments";
import { CategoryBadge, LatestTimeline, SectionHeader, StoryCard, Thumb } from "../components";
import { categoryName, getByPath, getNews, getPostsInCategory } from "@/lib/content";
import { readingMinutes } from "@/lib/format";
import { fixInlineColors } from "@/lib/content-colors";
import { sanitizeHtml } from "@/lib/sanitize";
import { postImage, withImageFallbacks } from "@/lib/images";
import { seoFor } from "@/lib/seo-auto";
import { tagSlug } from "@/lib/tags";
import { LANG_INFO, localLinks, localPath, type Lang } from "@/lib/i18n/config";
import { getPostTranslations, postLangs } from "@/lib/translations";
import type { Post } from "@/lib/types";
import { TranslationNote } from "../TranslationNote";
import { absUrl, ldJson, organization, shareMeta, siteOrigin } from "@/lib/seo-site";
import { getSettings, logoUrl } from "@/lib/settings";

type Props = { params: Promise<{ path: string[] }>; searchParams: Promise<Record<string, string>> };

/**
 * Splits post HTML after the n-th closing </p> that is not inside another block
 * (a <div>, quote, list, table…), so neither half is left with an unclosed tag that
 * the browser would repair differently from the server. The whole post comes first
 * when there is no such place.
 */
function splitAfterParagraph(html: string, n: number): [string, string] {
  const BLOCK = /<(\/?)(div|blockquote|figure|ul|ol|table|section|article|aside|details|p)\b[^>]*>/gi;
  let depth = 0;
  let count = 0;
  for (const m of html.matchAll(BLOCK)) {
    const closing = m[1] === "/";
    const tag = m[2].toLowerCase();
    if (tag === "p") {
      if (closing && depth === 0 && ++count === n) {
        const at = m.index! + m[0].length;
        return [html.slice(0, at), html.slice(at)];
      }
      continue;
    }
    depth = Math.max(0, depth + (closing ? -1 : 1));
  }
  return [html, ""];
}

// Every post and page keeps the exact URL it had on WordPress (looked up by path).

async function load(params: Props["params"]) {
  const { path } = await params;
  const source = getByPath("/" + path.join("/") + "/");
  if (!source) return undefined;
  const tr = await getTr();
  // Not translated yet: the Persian text itself, marked as such.
  return { post: tr.posts([source])[0], source, untranslated: !tr.readable([source]) };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const found = await load(params);
  if (!found) return {};
  const { post, untranslated } = found;
  // Title and description come from the post unless the editor wrote their own.
  const { title, description } = seoFor(post);
  const image = postImage(post);
  const share = shareMeta({ tr, type: post.type === "post" ? "article" : "website", title, description, url: post.path, image, alt: post.title });
  return {
    title,
    description,
    keywords: post.tags.length ? post.tags.map((t) => tr.x(t)) : undefined,
    alternates: tr.alt(post.path, postLangs(post.id)),
    ...(untranslated ? { robots: { index: false, follow: true } } : {}),
    ...share,
    openGraph: {
      ...share.openGraph,
      ...(post.type === "post" ? { publishedTime: post.date, modifiedTime: post.modified ?? post.date, authors: post.author ? [tr.x(post.author)] : undefined, tags: post.tags.map((t) => tr.x(t)) } : {}),
    },
  };
}

export default async function PostPage({ params, searchParams }: Props) {
  const tr = await getTr();
  const found = await load(params);
  if (!found) notFound();
  const { post, source, untranslated } = found;
  const textLang = untranslated ? { lang: "fa", dir: "rtl" as const } : {};
  const html = localLinks(tr.lang, fixInlineColors(withImageFallbacks(sanitizeHtml(post.content))));

  if (post.type === "page") {
    return (
      <article className="article article-page" {...textLang}>
        <h1>{post.title}</h1>
        <div className="prose" dangerouslySetInnerHTML={{ __html: html }} />
      </article>
    );
  }

  const related = post.categories[0]
    ? tr.posts(getPostsInCategory(post.categories[0]))
        .filter((p) => p.id !== post.id)
        .slice(0, 3)
    : [];
  const [bodyStart, bodyEnd] = splitAfterParagraph(html, 2);
  const latest = tr
    .posts(getNews())
    .filter((p) => p.id !== post.id)
    .slice(0, 6);

  return (
    <>
      <ReadingProgress />
      <NewsJsonLd post={post} langNow={untranslated ? "fa" : tr.lang} />
      <AdSlot slot={1} className="pbox-top" />
      <div className="article-layout">
        <article className="article">
          {tr.lang !== "fa" && <TranslationNote path={post.path} untranslated={untranslated} edited={!!getPostTranslations()[post.id]?.[tr.lang]?.edited} />}
          <header className="article-head">
            <div className="article-cats">
              {post.categories.map((c) => (
                <Link key={c} href={`/category/${c}/`}>
                  <CategoryBadge slug={c} />
                </Link>
              ))}
            </div>
            <h1 {...textLang}>{post.title}</h1>
            {post.excerpt && <p className="article-lede" {...textLang}>{post.excerpt}</p>}
            <div className="article-meta">
              <span className="avatar" aria-hidden="true">
                {(tr.x(post.author) || tr("تحریریه")).charAt(0)}
              </span>
              <div>
                <strong>{tr.x(post.author) || tr("تحریریه")}</strong>
                <span>{tr.rich("{0} · {1} دقیقه مطالعه", <time dateTime={post.date}>{tr.rich("{0} · ساعت {1}", tr.date(post.date), tr.time(post.date))}</time>, tr.num(readingMinutes(post.content)))}</span>
              </div>
            </div>
          </header>
          {post.featuredImage && <Thumb post={post} className="article-image" eager sizes="(max-width: 960px) 100vw, 820px" />}
          {/* Ad 3 sits after the second paragraph; short posts get it at the end. */}
          <div className="prose" {...textLang} dangerouslySetInnerHTML={{ __html: bodyStart }} />
          <AdSlot slot={3} className="pbox-inline" />
          {bodyEnd && <div className="prose" {...textLang} dangerouslySetInnerHTML={{ __html: bodyEnd }} />}
          {post.categories.includes("fan-reporter") && <FanReporterBox inline />}
          {post.tags.length > 0 && (
            <p className="tags">
              {post.tags.map((t) => (
                <Link key={t} href={`/tag/${tagSlug(t)}/`} rel="tag">
                  #{tr.x(t)}
                </Link>
              ))}
            </p>
          )}
          <ShareBar title={post.title} />
          <Comments post={source} sp={await searchParams} />
        </article>

        <aside className="sticky-side">
          <AdSlot slot={2} />
          <div className="panel">
            <SectionHeader title={tr("آخرین اخبار")} />
            <LatestTimeline posts={latest} />
          </div>
          <AdSlot slot={4} />
        </aside>
      </div>

      {related.length > 0 && (
        <section className="block">
          <SectionHeader title={tr("مطالب مرتبط")} href={`/category/${post.categories[0]}/`} />
          <div className="rail rail-3">
            {related.map((p) => (
              <StoryCard key={p.id} post={p} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

/** Google's news structured data (NewsArticle) and the breadcrumb trail, filled from the post. */
async function NewsJsonLd({ post, langNow }: { post: Post; langNow: Lang }) {
  const tr = await getTr();
  const origin = await siteOrigin();
  const image = postImage(post);
  const url = absUrl(origin, localPath(langNow, post.path));
  const { title, description } = seoFor(post);
  const cat = post.categories[0];
  const article = {
    "@type": post.type === "post" ? "NewsArticle" : "WebPage",
    "@id": `${url}#article`,
    headline: title.slice(0, 110),
    description,
    datePublished: post.date,
    dateModified: post.modified ?? post.date,
    ...(image ? { image: [absUrl(origin, image)] } : {}),
    author: post.author ? { "@type": "Person", name: tr.x(post.author) } : { "@id": `${origin}/#organization` },
    publisher: { "@id": `${origin}/#organization` },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    ...(cat ? { articleSection: tr.x(categoryName(cat)) } : {}),
    ...(post.tags.length ? { keywords: post.tags.map((t) => tr.x(t)).join(tr("، ")) } : {}),
    inLanguage: LANG_INFO[langNow].locale,
  };
  const crumbs = [
    { name: tr("خانه"), item: `${origin}${tr.href("/")}` },
    ...(cat ? [{ name: tr.x(categoryName(cat)), item: absUrl(origin, tr.href(`/category/${cat}/`)) }] : []),
    { name: post.title, item: url },
  ];
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      organization(origin),
      article,
      { "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: c.item })) },
    ],
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(data) }} />;
}
