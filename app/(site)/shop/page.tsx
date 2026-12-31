import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/lib/i18n/client";
import { getTr } from "@/lib/i18n/server";
import { canSeeShop, getCart, getProducts, getShop, shopOpen } from "@/lib/shop";
import { inStock } from "@/lib/shop-rules";
import { hiddenMeta, ProductCard, ShopHead } from "./parts";

export async function generateMetadata(): Promise<Metadata> {
  if (!(await canSeeShop())) return {};
  const tr = await getTr();
  return { title: tr("فروشگاه"), description: tr("پیراهن، شال گردن، کلاه، جوراب و یادگاری‌های نساجی مازندران"), alternates: tr.alt("/shop/"), ...hiddenMeta(shopOpen()) };
}

export default async function Shop({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await canSeeShop())) notFound();
  const tr = await getTr();
  const { c } = await searchParams;
  const { note, categories } = getShop();
  const all = getProducts().filter((p) => !p.hidden);
  const used = [...new Set([...categories, ...all.map((p) => p.category)])].filter((x) => all.some((p) => p.category === x));
  const now = typeof c === "string" && used.includes(c) ? c : undefined;
  // What can be bought comes first, the newest at the top.
  const list = all.filter((p) => !now || p.category === now).toSorted((a, b) => Number(inStock(b)) - Number(inStock(a)) || b.at.localeCompare(a.at));
  const count = (await getCart()).reduce((s, x) => s + x[2], 0);
  return (
    <div className="shop">
      <ShopHead title={tr("فروشگاه نساجی اسپرت")} count={count} open={shopOpen()} />
      {used.length > 1 && (
        <nav className="shop-cats" aria-label={tr("دسته‌ها")}>
          <Link href="/shop/" aria-current={now ? undefined : "page"}>{tr("همه")}</Link>
          {used.map((x) => <Link key={x} href={`/shop/?c=${encodeURIComponent(x)}`} aria-current={x === now ? "page" : undefined}>{tr.x(x)}</Link>)}
        </nav>
      )}
      {list.length ? <div className="shop-grid">{list.map((p, i) => <ProductCard key={p.id} p={p} lead={!i && !now && list.length > 4} />)}</div> : <p className="panel">{tr("هنوز کالایی در فروشگاه نیست.")}</p>}
      {note && <section className="panel shop-note"><h2>{tr("ارسال و مرجوعی")}</h2><p>{tr.x(note)}</p></section>}
    </div>
  );
}
