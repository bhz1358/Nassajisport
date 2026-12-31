import type { Metadata } from "next";
import Link from "@/lib/i18n/client";
import { type Tr, useTr } from "@/lib/i18n/server";
import { photoSet } from "@/lib/photo-sizes";
import { inStock, type Product } from "@/lib/shop-rules";

export const toman = (tr: Tr, n: number) => tr("{0} تومان", tr.num(n));

/** Until the shop opens, search engines must not keep its pages. */
export const hiddenMeta = (open: boolean): Metadata => (open ? {} : { robots: { index: false, follow: false } });

/** `plain`: on a product's page the product's own name is the heading. */
export function ShopHead({ title, count, open, plain = false }: { title: string; count: number; open: boolean; plain?: boolean }) {
  const tr = useTr();
  return (
    <>
      {!open && <p className="shop-closed">{tr("🔒 فروشگاه هنوز باز نشده است و فقط شما آن را می‌بینید.")}</p>}
      <div className="shop-head">
        {plain ? <p>{title}</p> : <h1 className="page-title">{title}</h1>}
        <nav aria-label={tr("فروشگاه")}>
          <Link href="/shop/">{tr("همهٔ کالاها")}</Link>
          <Link href="/shop/orders/">{tr("سفارش‌های من")}</Link>
          <Link href="/shop/cart/" className="btn btn-primary btn-sm">{count ? tr("سبد خرید ({0})", tr.num(count)) : tr("سبد خرید")}</Link>
        </nav>
      </div>
    </>
  );
}

export function Price({ p }: { p: Product }) {
  const tr = useTr();
  return (
    <span className="shop-price">
      {p.was && p.was > p.price && <s>{tr.num(p.was)}</s>}
      <b>{toman(tr, p.price)}</b>
    </span>
  );
}

export function ProductCard({ p, lead = false }: { p: Product; lead?: boolean }) {
  const tr = useTr();
  const off = p.was && p.was > p.price ? Math.round((1 - p.price / p.was) * 100) : 0;
  return (
    <Link href={`/shop/${p.id}/`} className={`shop-card${lead ? " is-lead" : ""}${inStock(p) ? "" : " is-out"}`}>
      <span className="shop-photo">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {p.photos[0] ? <img {...photoSet(p.photos[0], lead ? "(max-width: 720px) 92vw, 600px" : "(max-width: 720px) 44vw, 280px")} alt="" loading={lead ? undefined : "lazy"} /> : <i aria-hidden="true">🛍</i>}
        {!inStock(p) ? <em>{tr("ناموجود")}</em> : off > 0 && <em className="is-off">{tr("{0}٪ تخفیف", tr.num(off))}</em>}
      </span>
      <strong>{tr.x(p.name)}</strong>
      <Price p={p} />
    </Link>
  );
}
