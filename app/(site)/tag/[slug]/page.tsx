import { getTr } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import { notFound } from "next/navigation";
import { StoryCard } from "../../components";
import { postsWithTag, tagSlug } from "@/lib/tags";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tr = await getTr();
  const t = postsWithTag((await params).slug);
  if (!t) return {};
  const name = tr.x(t.name);
  const count = t.posts.length;
  return {
    title: name,
    description: tr("همهٔ اخبار و مطالب دربارهٔ «{0}» در نساجی اسپرت ({1} مطلب).", name, tr.num(count)),
    alternates: tr.alt(`/tag/${tagSlug(t.name)}/`),
    ...shareMeta({ tr, title: name, description: tr("همهٔ اخبار و مطالب دربارهٔ «{0}» در نساجی اسپرت.", name), url: `/tag/${tagSlug(t.name)}/` }),
    // A tag with a single post is thin: kept for visitors, not for search engines.
    ...(tr.readable(t.posts) < 2 ? { robots: { index: false, follow: true } } : {}),
  };
}

/** /tag/<slug>/ — posts with this tag (the old WordPress tag pages keep working). */
export default async function TagPage({ params }: Props) {
  const tr = await getTr();
  const t = postsWithTag((await params).slug);
  if (!t) notFound();
  const posts = tr.posts(t.posts);
  return (
    <section>
      <h1 className="page-title">
        {tr.x(t.name)} <small className="muted">{tr.rich("· {0} مطلب", tr.num(posts.length))}</small>
      </h1>
      <div className="rail rail-3 wrap">
        {posts.slice(0, 60).map((p) => (
          <StoryCard key={p.id} post={p} />
        ))}
      </div>
    </section>
  );
}
