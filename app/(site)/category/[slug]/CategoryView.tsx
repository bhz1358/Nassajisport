import { getTr, useTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import Link from "@/lib/i18n/client";
import { notFound } from "next/navigation";
import { AdSlot } from "../../ad-slot";
import { LeadStory, StoryCard, VideoCard } from "../../components";
import { getCategory, getPostsInCategory } from "@/lib/content";
import { NoNews } from "../../no-news";
import { VIDEO_CATEGORY } from "@/lib/site";

/** Posts per category page (the old WordPress paging: /category/<slug>/page/<n>/). */
export const PER_PAGE = 24;
const href = (slug: string, n: number) => (n <= 1 ? `/category/${slug}/` : `/category/${slug}/page/${n}/`);

export async function categoryMetadata(slugRaw: string, n: number): Promise<Metadata> {
  const tr = await getTr();
  const slug = decodeURIComponent(slugRaw);
  const cat = getCategory(slug);
  if (!cat) return {};
  const count = tr.posts(getPostsInCategory(slug)).length;
  const pages = Math.max(1, Math.ceil(count / PER_PAGE));
  if (n > pages) return {};
  const name = tr.x(cat.name);
  const title = n > 1 ? tr("{0} – صفحهٔ {1}", name, tr.num(n)) : name;
  const description = tr("آخرین اخبار و مطالب «{0}» دربارهٔ نساجی مازندران و فوتبال ایران{1}.", name, n > 1 ? tr("، صفحهٔ {0}", tr.num(n)) : "");
  return {
    title,
    description,
    // Pages past the first hold different posts in each language: no counterpart to point at.
    alternates: tr.alt(href(slug, n), n > 1 ? [tr.lang] : undefined),
    ...(!count ? { robots: { index: false, follow: true } } : {}),
    ...shareMeta({ tr, title, description, url: href(slug, n) }),
  };
}

export function CategoryView({ slugRaw, n }: { slugRaw: string; n: number }) {
  const tr = useTr();
  const slug = decodeURIComponent(slugRaw);
  const cat = getCategory(slug);
  if (!cat) notFound();
  const all = tr.posts(getPostsInCategory(slug));
  const pages = Math.max(1, Math.ceil(all.length / PER_PAGE));
  if (!Number.isInteger(n) || n < 1 || n > pages) notFound();
  const list = all.slice((n - 1) * PER_PAGE, n * PER_PAGE);
  const [first, ...rest] = n === 1 ? list : [undefined, ...list];
  const isVideo = slug === VIDEO_CATEGORY;
  const nums = [...new Set([1, n - 2, n - 1, n, n + 1, n + 2, pages])].filter((x) => x >= 1 && x <= pages).sort((a, b) => a - b);

  return (
    <section>
      <AdSlot slot={1} className="pbox-top" />
      <h1 className="page-title">
        {tr.x(cat.name)}
        {n > 1 && <small className="muted">{tr.rich(" · صفحهٔ {0}", tr.num(n))}</small>}
      </h1>
      {!list.length ? (
        <>
          <p className="muted">{tr("هنوز مطلبی در این بخش نیست.")}</p>
          <NoNews path={href(slug, 1)} />
        </>
      ) : (
        <>
          {first && (
            <div className="category-lead">
              <LeadStory post={first} />
            </div>
          )}
          <div className={isVideo ? "video-grid on-light" : "rail rail-3 wrap"}>
            {rest.filter((p) => !!p).map((p) => (isVideo ? <VideoCard key={p!.id} post={p!} /> : <StoryCard key={p!.id} post={p!} />))}
          </div>
        </>
      )}
      {pages > 1 && (
        <nav className="pager" aria-label={tr("صفحه‌ها")}>
          {n > 1 && <Link href={href(slug, n - 1)} rel="prev">{tr("→ جدیدتر")}</Link>}
          {nums.map((x, i) => (
            <span key={x}>
              {i > 0 && x - nums[i - 1] > 1 && <span className="pager-gap">…</span>}
              {x === n ? <b aria-current="page">{tr.num(x)}</b> : <Link href={href(slug, x)}>{tr.num(x)}</Link>}
            </span>
          ))}
          {n < pages && <Link href={href(slug, n + 1)} rel="next">{tr("قدیمی‌تر ←")}</Link>}
        </nav>
      )}
    </section>
  );
}
