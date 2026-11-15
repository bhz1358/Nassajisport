import type { Metadata } from "next";
import { CategoryView, categoryMetadata } from "../../CategoryView";

type Props = { params: Promise<{ slug: string; n: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug, n } = await params;
  return categoryMetadata(slug, Number(n));
}

/** /category/<slug>/page/<n>/ — the old WordPress paging. */
export default async function CategoryPaged({ params }: Props) {
  const { slug, n } = await params;
  return <CategoryView slugRaw={slug} n={Number(n)} />;
}
