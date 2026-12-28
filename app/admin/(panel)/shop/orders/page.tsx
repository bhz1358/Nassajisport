import type { Metadata } from "next";
import { faNum, faShortDate, faTime } from "@/lib/format";
import { getOrders, requireShopOwner } from "@/lib/shop";
import { NEXT, orderNo, STATUS, type OrderStatus } from "@/lib/shop-rules";
import { Flash, PageHead } from "../../../ui";
import { SubmitButton } from "../../../ui-client";
import { changeOrder } from "../actions";

export const metadata: Metadata = { title: "سفارش‌ها" };
export const dynamic = "force-dynamic";

const DO: Record<OrderStatus, string> = { new: "پرداخت پیدا نشد", claimed: "", paid: "پول رسید", sent: "ارسال شد", cancelled: "لغو" };
const RANK: Record<OrderStatus, number> = { claimed: 0, paid: 1, new: 2, sent: 3, cancelled: 3 };

export default async function OrdersAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireShopOwner();
  const orders = getOrders().toSorted((a, b) => RANK[a.status] - RANK[b.status] || b.id - a.id).slice(0, 300);
  return (
    <>
      <PageHead title="سفارش‌های فروشگاه" back="/admin/shop/" />
      <Flash searchParams={searchParams} />
      <p className="a-hint">پیش از زدن «پول رسید»، واریز را در حساب بانکی خود ببینید. نتیجهٔ هر دکمه در بله یا تلگرام به خریدار گفته می‌شود. با لغو، کالاها به موجودی برمی‌گردند.</p>
      {!orders.length && <div className="a-card">هنوز سفارشی نیامده است.</div>}
      {orders.map((o) => (
        <div key={o.id} className="a-card" id={`o-${o.id}`}>
          <h2>سفارش {orderNo(o)} <span className={`a-tag ${o.status === "claimed" ? "is-warn" : o.status === "sent" ? "is-ok" : o.status === "paid" ? "is-accent" : ""}`}>{STATUS[o.status]}</span></h2>
          <p className="a-hint">{faShortDate(o.at)}، {faTime(o.at)}</p>
          <ul>{o.items.map((i) => <li key={i.pid + i.size}>{i.name}{i.size && ` (${i.size})`} × {faNum(i.n)}، {faNum(i.price * i.n)} تومان</li>)}</ul>
          <p><b>جمع: {faNum(o.total)} تومان</b> (ارسال: {o.shipping ? faNum(o.shipping) : "رایگان"})</p>
          <p>{o.name} · <a href={`tel:${o.phone}`} dir="ltr">{o.phone}</a><br />{o.city}، {o.address}<br />کد پستی: <span dir="ltr">{o.postal}</span></p>
          {o.note && <p>توضیح خریدار: {o.note}</p>}
          {o.payRef && <p>پیگیری پرداخت: <b dir="auto">{o.payRef}</b></p>}
          {o.post && <p>کد رهگیری پست: <b dir="ltr">{o.post}</b></p>}
          {NEXT[o.status].length > 0 && (
            <div className="a-form-row" style={{ marginTop: 10 }}>
              {NEXT[o.status].map((to) => (
                <form key={to} action={changeOrder} style={{ display: "flex", gap: 8 }}>
                  <input type="hidden" name="order" value={o.id} /><input type="hidden" name="to" value={to} />
                  {to === "sent" && <input name="post" placeholder="کد رهگیری پست" aria-label="کد رهگیری پست" dir="ltr" />}
                  <SubmitButton className={`a-btn ${to === "cancelled" ? "a-btn-danger" : to === "new" ? "" : "a-btn-primary"}`} confirm={to === "cancelled" ? "این سفارش لغو شود؟" : undefined}>{DO[to]}</SubmitButton>
                </form>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
