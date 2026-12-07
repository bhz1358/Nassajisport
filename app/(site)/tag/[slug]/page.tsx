import type { Metadata } from "next";
import { shareMeta } from "@/lib/seo-site";
import { notFound } from "next/navigation";
import { StoryCard } from "../../components";
import { faNum } from "@/lib/format";
import { postsWithTag, tagSlug } from "@/lib/tags";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const t = postsWithTag((await params).slug);
  if (!t) return {};
  return {
    title: t.name,
    description: `همهٔ اخبار و مطالب دربارهٔ «${t.name}» در نساجی اسپرت (${faNum(t.posts.length)} مطلب).`,
    alternates: { canonical: `/tag/${tagSlug(t.name)}/` },
    ...shareMeta({ title: t.name, description: `همهٔ اخبار و مطالب دربارهٔ «${t.name}» در نساجی اسپرت.`, url: `/tag/${tagSlug(t.name)}/` }),
    // A tag with a single post is thin: kept for visitors, not for search engines.
    ...(t.posts.length < 2 ? { robots: { index: false, follow: true } } : {}),
  };
}

/** /tag/<slug>/ — posts with this tag (the old WordPress tag pages keep working). */
export default async function TagPage({ params }: Props) {
  const t = postsWithTag((await params).slug);
  if (!t) notFound();
  return (
    <section>
      <h1 className="page-title">
        {t.name} <small className="muted">· {faNum(t.posts.length)} مطلب</small>
      </h1>
      <div className="rail rail-3 wrap">
        {t.posts.slice(0, 60).map((p) => (
          <StoryCard key={p.id} post={p} />
        ))}
      </div>
    </section>
  );
}
