import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AdSlot } from "../../ad-slot";
import { LeadStory, StoryCard, VideoCard } from "../../components";
import { getCategory, getPostsInCategory } from "@/lib/content";
import { faNum } from "@/lib/format";
import { VIDEO_CATEGORY } from "@/lib/site";

/** Posts per category page (the old WordPress paging: /category/<slug>/page/<n>/). */
export const PER_PAGE = 24;
const href = (slug: string, n: number) => (n <= 1 ? `/category/${slug}/` : `/category/${slug}/page/${n}/`);

export function categoryMetadata(slugRaw: string, n: number): Metadata {
  const slug = decodeURIComponent(slugRaw);
  const cat = getCategory(slug);
  if (!cat) return {};
  const pages = Math.max(1, Math.ceil(getPostsInCategory(slug).length / PER_PAGE));
  if (n > pages) return {};
  const title = n > 1 ? `${cat.name} – صفحهٔ ${faNum(n)}` : cat.name;
  return {
    title,
    description: `آخرین اخبار و مطالب «${cat.name}» دربارهٔ نساجی مازندران و فوتبال ایران${n > 1 ? `، صفحهٔ ${faNum(n)}` : ""}.`,
    alternates: { canonical: href(slug, n) },
    ...shareMeta({ title, description: `آخرین اخبار و مطالب «${cat.name}» دربارهٔ نساجی مازندران و فوتبال ایران${n > 1 ? `، صفحهٔ ${faNum(n)}` : ""}.`, url: href(slug, n) }),
  };
}

export function CategoryView({ slugRaw, n }: { slugRaw: string; n: number }) {
  const slug = decodeURIComponent(slugRaw);
  const cat = getCategory(slug);
  if (!cat) notFound();
  const all = getPostsInCategory(slug);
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
        {cat.name}
        {n > 1 && <small className="muted"> · صفحهٔ {faNum(n)}</small>}
      </h1>
      {!list.length ? (
        <p className="muted">هنوز مطلبی در این بخش نیست.</p>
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
        <nav className="pager" aria-label="صفحه‌ها">
          {n > 1 && <Link href={href(slug, n - 1)} rel="prev">→ جدیدتر</Link>}
          {nums.map((x, i) => (
            <span key={x}>
              {i > 0 && x - nums[i - 1] > 1 && <span className="pager-gap">…</span>}
              {x === n ? <b aria-current="page">{faNum(x)}</b> : <Link href={href(slug, x)}>{faNum(x)}</Link>}
            </span>
          ))}
          {n < pages && <Link href={href(slug, n + 1)} rel="next">قدیمی‌تر ←</Link>}
        </nav>
      )}
    </section>
  );
}
