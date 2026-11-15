import type { Metadata } from "next";
import { CategoryView, categoryMetadata } from "./CategoryView";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return categoryMetadata((await params).slug, 1);
}

export default async function CategoryPage({ params }: Props) {
  return <CategoryView slugRaw={(await params).slug} n={1} />;
}
