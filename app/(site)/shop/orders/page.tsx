import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/lib/i18n/client";
import { getTr } from "@/lib/i18n/server";
import { currentFan } from "@/lib/fans";
import { canSeeShop, fanOrders, getCart, getShop, shopOpen } from "@/lib/shop";
import { STATUS } from "@/lib/shop-rules";
import { cancelOrder, claimPayment } from "../actions";
import { ShopHead, toman } from "../parts";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return (await canSeeShop()) ? { title: tr("سفارش‌های من"), robots: { index: false } } : {};
}

export default async function Orders({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  if (!(await canSeeShop())) notFound();
  const tr = await getTr();
  const { card, cardName } = getShop();
  const fan = await currentFan();
  const orders = fan ? fanOrders(fan.id) : [];
  const placed = (await searchParams).new === "1" && orders.length > 0;
  return (
    <div className="shop">
      <ShopHead title={tr("سفارش‌های من")} count={(await getCart()).reduce((s, x) => s + x[2], 0)} open={shopOpen()} />
      {placed && <p className="shop-ok" role="status">{tr("سفارش شما ثبت شد. برای نهایی شدن، مبلغ را پرداخت کنید.")}</p>}
      {!fan && <div className="panel shop-empty"><p>{tr("برای دیدن سفارش‌ها وارد حساب هواداری شوید.")}</p><Link href="/predict/login/?next=/shop/orders/" className="btn btn-primary">{tr("ورود / ثبت‌نام رایگان")}</Link></div>}
      {fan && !orders.length && <div className="panel shop-empty"><p>{tr("هنوز سفارشی ندارید.")}</p><Link href="/shop/" className="btn btn-primary">{tr("دیدن کالاها")}</Link></div>}
      {orders.map((o) => (
        <article key={o.id} className="panel shop-order">
          <header><h2>{tr("سفارش {0}", tr.digits(String(o.id)))}</h2><span className={`shop-status is-${o.status}`}>{tr(STATUS[o.status])}</span><small className="muted">{tr.date(o.at)}</small></header>
          <ul>{o.items.map((i) => <li key={i.pid + i.size}>{tr.x(i.name)}{i.size && ` (${tr.x(i.size)})`} × {tr.num(i.n)}<b>{toman(tr, i.price * i.n)}</b></li>)}</ul>
          <p className="shop-total">{tr("هزینهٔ ارسال")}: {o.shipping ? toman(tr, o.shipping) : tr("رایگان")} · <b>{tr("مبلغ قابل پرداخت")}: {toman(tr, o.total)}</b></p>
          <p className="muted">{o.name}، {o.city}، {o.address}</p>
          {o.post && <p>{tr("کد رهگیری پست")}: <b dir="ltr">{o.post}</b></p>}
          {o.status === "new" && (
            <div className="shop-pay">
              {card ? (
                <>
                  <p>{tr("مبلغ را به این کارت واریز کنید و شمارهٔ پیگیری یا ۴ رقم آخر کارت خود را بنویسید:")}</p>
                  <p className="shop-cardno"><b dir="ltr">{card.replace(/(\d{4})(?=\d)/g, "$1 ")}</b>{cardName && <span>{tr("به نام {0}", cardName)}</span>}</p>
                  <form action={claimPayment}>
                    <input type="hidden" name="order" value={o.id} />
                    <input name="ref" required minLength={4} maxLength={80} aria-label={tr("شمارهٔ پیگیری پرداخت")} placeholder={tr("شمارهٔ پیگیری پرداخت")} />
                    <button className="btn btn-primary">{tr("پرداخت کردم")}</button>
                  </form>
                </>
              ) : (
                <p>{tr("برای پرداخت با شما تماس می‌گیریم.")}</p>
              )}
              <form action={cancelOrder}><input type="hidden" name="order" value={o.id} /><button className="shop-del">{tr("لغو سفارش")}</button></form>
            </div>
          )}
        </article>
      ))}
    </div>
  );
}
