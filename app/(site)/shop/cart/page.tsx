import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/lib/i18n/client";
import { getTr } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { photoSet } from "@/lib/photo-sizes";
import { canSeeShop, fanOrders, getCart, getProducts, getShop, shopOpen } from "@/lib/shop";
import { cartLines, MAX_EACH, totals } from "@/lib/shop-rules";
import { changeLine } from "../actions";
import { ShopHead, toman } from "../parts";
import { CheckoutForm } from "./form";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return (await canSeeShop()) ? { title: tr("سبد خرید"), robots: { index: false } } : {};
}

export default async function Cart() {
  if (!(await canSeeShop())) notFound();
  const tr = await getTr();
  const settings = getShop();
  const cart = await getCart();
  const lines = cartLines(cart, getProducts());
  const sum = totals(lines, settings);
  const fan = await currentFan();
  const last = fan ? fanOrders(fan.id)[0] : undefined;
  // Lines whose product or size is gone would block the order: they are shown to be taken out.
  const gone = cart.filter((c) => !lines.some((l) => l.product.id === c[0] && l.size === c[1]));
  const ready = !gone.length && !lines.some((l) => l.short);
  return (
    <div className="shop">
      <ShopHead title={tr("سبد خرید")} count={lines.reduce((s, l) => s + l.n, 0)} open={shopOpen()} />
      {!cart.length ? (
        <div className="panel shop-empty"><p>{tr("سبد خرید خالی است.")}</p><Link href="/shop/" className="btn btn-primary">{tr("دیدن کالاها")}</Link></div>
      ) : (
        <div className="shop-cart">
          <section className="panel">
            <ul className="shop-lines">
              {lines.map((l) => {
                const left = l.product.sizes.find((s) => s.label === l.size)!.stock;
                const max = Math.min(MAX_EACH, Math.max(left, l.n));
                return (
                  <li key={l.product.id + l.size}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {l.product.photos[0] ? <img {...photoSet(l.product.photos[0], "88px")} alt="" width={88} height={88} /> : <i aria-hidden="true">🛍</i>}
                    <div>
                      <Link href={`/shop/${l.product.id}/`}>{tr.x(l.product.name)}</Link>
                      {l.size && <small>{tr("سایز {0}", tr.x(l.size))}</small>}
                      <b>{toman(tr, l.product.price * l.n)}</b>
                      {l.short && <small className="shop-warn">{left ? tr("فقط {0} عدد مانده است.", tr.num(left)) : tr("تمام شده است؛ آن را حذف کنید.")}</small>}
                    </div>
                    <div className="shop-qty">
                      {([["+", l.n + 1, l.n >= max || l.short, tr("یکی بیشتر")], ["−", l.n - 1, l.n <= 1, tr("یکی کمتر")]] as const).map(([sign, n, off, label], i) => (
                        <form key={sign} action={changeLine} style={{ order: i * 2 }}>
                          <input type="hidden" name="product" value={l.product.id} /><input type="hidden" name="size" value={l.size} /><input type="hidden" name="n" value={n} />
                          <button disabled={off} aria-label={label}>{sign}</button>
                        </form>
                      ))}
                      <span style={{ order: 1 }}>{tr.num(l.n)}</span>
                      <form action={changeLine} style={{ order: 3 }}>
                        <input type="hidden" name="product" value={l.product.id} /><input type="hidden" name="size" value={l.size} /><input type="hidden" name="n" value="0" />
                        <button className="shop-del">{tr("حذف")}</button>
                      </form>
                    </div>
                  </li>
                );
              })}
              {gone.map((c) => (
                <li key={c[0] + c[1]}>
                  <div><small className="shop-warn">{tr("این کالا دیگر فروخته نمی‌شود.")}</small></div>
                  <form action={changeLine} className="shop-qty">
                    <input type="hidden" name="product" value={c[0]} /><input type="hidden" name="size" value={c[1]} /><input type="hidden" name="n" value="0" />
                    <button className="shop-del">{tr("حذف")}</button>
                  </form>
                </li>
              ))}
            </ul>
          </section>
          <section className="panel shop-bill">
            <dl className="shop-sum">
              <div><dt>{tr("جمع کالاها")}</dt><dd>{toman(tr, sum.goods)}</dd></div>
              <div><dt>{tr("هزینهٔ ارسال")}</dt><dd>{sum.shipping ? toman(tr, sum.shipping) : tr("رایگان")}</dd></div>
              <div className="is-total"><dt>{tr("مبلغ قابل پرداخت")}</dt><dd>{toman(tr, sum.total)}</dd></div>
            </dl>
          </section>
          <section className="panel">
            <h2>{tr("نشانی گیرنده")}</h2>
            {!fan ? (
              <div className="shop-empty"><p>{tr("برای ثبت سفارش وارد حساب هواداری شوید.")}</p><Link href="/predict/login/?next=/shop/cart/" className="btn btn-primary">{tr("ورود / ثبت‌نام رایگان")}</Link></div>
            ) : !isRegistered(fan) ? (
              <div className="shop-empty"><p>{tr("اول ثبت‌نام خود را کامل کنید (نام و نام خانوادگی).")}</p><Link href="/predict/me/?next=/shop/cart/" className="btn btn-primary">{tr("تکمیل ثبت‌نام")}</Link></div>
            ) : ready ? (
              <CheckoutForm total={sum.total} start={{ name: last?.name ?? `${fan.firstName} ${fan.lastName}`, phone: last?.phone ?? fan.phone, city: last?.city ?? "", address: last?.address ?? "", postal: last?.postal ?? "" }} />
            ) : (
              <p>{tr("اول کالاهای ناموجود را از سبد حذف یا تعدادشان را کم کنید.")}</p>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
