import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTr } from "@/lib/i18n/server";
import { photoSet } from "@/lib/photo-sizes";
import { absUrl, ldJson, siteOrigin } from "@/lib/seo-site";
import { canSeeShop, getCart, getProducts, shopOpen } from "@/lib/shop";
import { inStock } from "@/lib/shop-rules";
import { addToCart } from "../actions";
import { hiddenMeta, Price, ShopHead } from "../parts";

type Props = { params: Promise<{ id: string }> };

async function find({ params }: Props) {
  const { id } = await params;
  return (await canSeeShop()) ? getProducts().find((p) => p.id === id && !p.hidden) : undefined;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const p = await find(props);
  if (!p) return {};
  const tr = await getTr();
  return { title: tr.x(p.name), description: tr.x(p.text).slice(0, 160) || undefined, alternates: tr.alt(`/shop/${p.id}/`), ...(p.photos[0] ? { openGraph: { images: [p.photos[0]] } } : {}), ...hiddenMeta(shopOpen()) };
}

export default async function ProductPage(props: Props) {
  const p = await find(props);
  if (!p) notFound();
  const tr = await getTr();
  const origin = await siteOrigin();
  const one = p.sizes.length === 1 && !p.sizes[0].label;
  const first = p.sizes.find((s) => s.stock > 0);
  // Google asks for prices in the official currency: rial.
  const ld = { "@context": "https://schema.org", "@type": "Product", name: p.name, description: p.text, image: p.photos.map((x) => absUrl(origin, x)), offers: { "@type": "Offer", price: p.price * 10, priceCurrency: "IRR", availability: `https://schema.org/${first ? "InStock" : "OutOfStock"}`, url: absUrl(origin, `/shop/${p.id}/`) } };
  return (
    <div className="shop">
      {shopOpen() && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: ldJson(ld) }} />}
      <ShopHead plain title={tr("فروشگاه نساجی اسپرت")} count={(await getCart()).reduce((s, x) => s + x[2], 0)} open={shopOpen()} />
      <div className="shop-item">
        <div className="shop-photos">
          {p.photos.length ? (
            // eslint-disable-next-line @next/next/no-img-element
            p.photos.map((x, i) => <img key={x} {...photoSet(x, "(max-width: 720px) 88vw, (max-width: 960px) 46vw, 710px")} alt={i ? "" : tr.x(p.name)} loading={i ? "lazy" : undefined} />)
          ) : (
            <span className="shop-photo"><i aria-hidden="true">🛍</i></span>
          )}
        </div>
        <form action={addToCart} className="panel shop-buy">
          <span className="shop-kind">{tr.x(p.category)}</span>
          <h1>{tr.x(p.name)}</h1>
          <Price p={p} />
          <input type="hidden" name="product" value={p.id} />
          {one ? (
            <input type="hidden" name="size" value="" />
          ) : (
            <fieldset>
              <legend>{tr("سایز")}</legend>
              {p.sizes.map((s) => (
                <label key={s.label}>
                  <input type="radio" name="size" value={s.label} required disabled={!s.stock} defaultChecked={p.sizes.length === 1} />
                  <span>{tr.x(s.label)}</span>
                </label>
              ))}
            </fieldset>
          )}
          {p.sizes.some((s) => s.stock > 0 && s.stock <= 3) && <p className="shop-few">{tr("موجودی محدود است.")}</p>}
          <button className="btn btn-primary btn-block" disabled={!inStock(p)}>{first ? tr("افزودن به سبد خرید") : tr("ناموجود")}</button>
          {p.text && <p className="shop-text">{tr.x(p.text)}</p>}
        </form>
      </div>
    </div>
  );
}
