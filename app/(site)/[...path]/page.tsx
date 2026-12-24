import { FanReporterBox } from "../fan-reporter/box";
import type { Metadata } from "next";
import { AdSlot } from "../ad-slot";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ReadingProgress, ShareBar } from "../client";
import { Comments } from "../Comments";
import { CategoryBadge, LatestTimeline, SectionHeader, StoryCard, Thumb } from "../components";
import { categoryName, getByPath, getNews, getPostsInCategory } from "@/lib/content";
import { faDate, faNum, faTime, readingMinutes } from "@/lib/format";
import { fixInlineColors } from "@/lib/content-colors";
import { sanitizeHtml } from "@/lib/sanitize";
import { postImage, withImageFallbacks } from "@/lib/images";
import { seoFor } from "@/lib/seo-auto";
import { tagSlug } from "@/lib/tags";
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
  return getByPath("/" + path.join("/") + "/");
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await load(params);
  if (!post) return {};
  // Title and description come from the post unless the editor wrote their own.
  const { title, description } = seoFor(post);
  const image = postImage(post);
  const share = shareMeta({ type: post.type === "post" ? "article" : "website", title, description, url: post.path, image, alt: post.title });
  return {
    title,
    description,
    keywords: post.tags.length ? post.tags : undefined,
    alternates: { canonical: post.path },
    ...share,
    openGraph: {
      ...share.openGraph,
      ...(post.type === "post" ? { publishedTime: post.date, modifiedTime: post.modified ?? post.date, authors: post.author ? [post.author] : undefined, tags: post.tags } : {}),
    },
  };
}

export default async function PostPage({ params, searchParams }: Props) {
  const post = await load(params);
  if (!post) notFound();

  if (post.type === "page") {
    return (
      <article className="article article-page">
        <h1>{post.title}</h1>
        <div className="prose" dangerouslySetInnerHTML={{ __html: fixInlineColors(withImageFallbacks(sanitizeHtml(post.content))) }} />
      </article>
    );
  }

  const related = post.categories[0]
    ? getPostsInCategory(post.categories[0])
        .filter((p) => p.id !== post.id)
        .slice(0, 3)
    : [];
  const [bodyStart, bodyEnd] = splitAfterParagraph(fixInlineColors(withImageFallbacks(sanitizeHtml(post.content))), 2);
  const latest = getNews()
    .filter((p) => p.id !== post.id)
    .slice(0, 6);

  return (
    <>
      <ReadingProgress />
      <NewsJsonLd post={post} />
      <AdSlot slot={1} className="pbox-top" />
      <div className="article-layout">
        <article className="article">
          <header className="article-head">
            <div className="article-cats">
              {post.categories.map((c) => (
                <Link key={c} href={`/category/${c}/`}>
                  <CategoryBadge slug={c} />
                </Link>
              ))}
            </div>
            <h1>{post.title}</h1>
            {post.excerpt && <p className="article-lede">{post.excerpt}</p>}
            <div className="article-meta">
              <span className="avatar" aria-hidden="true">
                {(post.author ?? "ت").charAt(0)}
              </span>
              <div>
                <strong>{post.author ?? "تحریریه"}</strong>
                <span>
                  <time dateTime={post.date}>
                    {faDate(post.date)} · ساعت {faTime(post.date)}
                  </time>
                  {" · "}
                  {faNum(readingMinutes(post.content))} دقیقه مطالعه
                </span>
              </div>
            </div>
          </header>
          {post.featuredImage && <Thumb post={post} className="article-image" />}
          {/* Ad 3 sits after the second paragraph; short posts get it at the end. */}
          <div className="prose" dangerouslySetInnerHTML={{ __html: bodyStart }} />
          <AdSlot slot={3} className="pbox-inline" />
          {bodyEnd && <div className="prose" dangerouslySetInnerHTML={{ __html: bodyEnd }} />}
          {post.categories.includes("fan-reporter") && <FanReporterBox inline />}
          {post.tags.length > 0 && (
            <p className="tags">
              {post.tags.map((t) => (
                <Link key={t} href={`/tag/${tagSlug(t)}/`} rel="tag">
                  #{t}
                </Link>
              ))}
            </p>
          )}
          <ShareBar title={post.title} />
          <Comments post={post} sp={await searchParams} />
        </article>

        <aside className="sticky-side">
          <AdSlot slot={2} />
          <div className="panel">
            <SectionHeader title="آخرین اخبار" />
            <LatestTimeline posts={latest} />
          </div>
          <AdSlot slot={4} />
        </aside>
      </div>

      {related.length > 0 && (
        <section className="block">
          <SectionHeader title="مطالب مرتبط" href={`/category/${post.categories[0]}/`} />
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
async function NewsJsonLd({ post }: { post: NonNullable<Awaited<ReturnType<typeof load>>> }) {
  const origin = await siteOrigin();
  const image = postImage(post);
  const url = absUrl(origin, post.path);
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
    author: post.author ? { "@type": "Person", name: post.author } : { "@id": `${origin}/#organization` },
    publisher: { "@id": `${origin}/#organization` },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    ...(cat ? { articleSection: categoryName(cat) } : {}),
    ...(post.tags.length ? { keywords: post.tags.join("، ") } : {}),
    inLanguage: "fa-IR",
  };
  const crumbs = [
    { name: "خانه", item: `${origin}/` },
    ...(cat ? [{ name: categoryName(cat), item: absUrl(origin, `/category/${cat}/`) }] : []),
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
