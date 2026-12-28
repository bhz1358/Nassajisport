import type { Metadata } from "next";
import Link from "next/link";
import { faNum } from "@/lib/format";
import { getProducts, getShop, openOrders, requireShopOwner } from "@/lib/shop";
import { Field, Flash, PageHead } from "../../ui";
import { SubmitButton } from "../../ui-client";
import { saveSettings } from "./actions";

export const metadata: Metadata = { title: "فروشگاه" };
export const dynamic = "force-dynamic";

export default async function ShopAdmin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireShopOwner();
  const s = getShop();
  const products = getProducts();
  const waiting = openOrders();
  return (
    <>
      <PageHead title="فروشگاه">
        <Link className="a-btn a-btn-primary" href="/admin/shop/new/">کالای تازه</Link>
        <Link className="a-btn" href="/admin/shop/orders/">سفارش‌ها{waiting > 0 && ` (${faNum(waiting)})`}</Link>
        <Link className="a-btn" href="/shop/" target="_blank">دیدن فروشگاه ↗</Link>
      </PageHead>
      <Flash searchParams={searchParams} />
      <div className="a-card">
        <p>{s.open ? "🟢 فروشگاه باز است و همه آن را می‌بینند." : "🔒 فروشگاه بسته است: فقط شما، با همین مرورگری که وارد پنل شده‌اید، آن را در سایت می‌بینید."}</p>
        <p className="a-hint">این بخش پنل فقط برای حساب شماست؛ مدیرهای دیگر آن را در منو نمی‌بینند و نمی‌توانند بازش کنند.</p>
      </div>
      <div className="a-card a-table-wrap">
        {products.length ? (
          <table className="a-table">
            <thead><tr><th></th><th>کالا</th><th>دسته</th><th>قیمت (تومان)</th><th>موجودی</th><th></th></tr></thead>
            <tbody>
              {products.map((p) => (
                <tr key={p.id} className={p.hidden ? "is-muted" : undefined}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <td>{p.photos[0] && <img src={`${p.photos[0]}?w=320`} alt="" width={48} height={48} style={{ objectFit: "cover", borderRadius: 8 }} />}</td>
                  <td><Link href={`/admin/shop/${p.id}/`} className="a-strong">{p.name}</Link>{p.hidden && <span className="a-tag">پنهان</span>}</td>
                  <td>{p.category}</td>
                  <td>{faNum(p.price)}</td>
                  <td>{p.sizes.map((x) => `${x.label ? `${x.label}: ` : ""}${faNum(x.stock)}`).join("، ")}{p.sizes.every((x) => !x.stock) && <span className="a-tag is-warn">تمام شده</span>}</td>
                  <td><Link href={`/admin/shop/${p.id}/`} className="a-btn a-btn-small">ویرایش</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p style={{ padding: 18 }}>هنوز کالایی نیست. با «کالای تازه» شروع کنید.</p>
        )}
      </div>
      <form action={saveSettings} className="a-card">
        <h2>تنظیمات فروشگاه</h2>
        <label className="a-check" style={{ marginBottom: 12 }}><input type="checkbox" name="open" defaultChecked={!!s.open} /> فروشگاه برای همه باز باشد</label>
        <div className="a-grid-fields">
          <Field label="شمارهٔ کارت" hint="خریدار مبلغ را به این کارت می‌ریزد و شمارهٔ پیگیری را ثبت می‌کند"><input name="card" defaultValue={s.card} dir="ltr" inputMode="numeric" /></Field>
          <Field label="نام صاحب کارت"><input name="cardName" defaultValue={s.cardName} /></Field>
          <Field label="هزینهٔ ارسال (تومان)" hint="صفر: رایگان"><input name="shipping" defaultValue={s.shipping || ""} dir="ltr" inputMode="numeric" /></Field>
          <Field label="ارسال رایگان از (تومان)" hint="خالی: این امکان نباشد"><input name="freeFrom" defaultValue={s.freeFrom || ""} dir="ltr" inputMode="numeric" /></Field>
        </div>
        <Field label="ارسال و مرجوعی" hint="پایین صفحهٔ فروشگاه دیده می‌شود: زمان ارسال، شرایط پس دادن کالا، راه تماس"><textarea name="note" rows={4} defaultValue={s.note} /></Field>
        <Field label="دسته‌ها" hint="هر خط یک دسته"><textarea name="categories" rows={7} defaultValue={s.categories.join("\n")} /></Field>
        <SubmitButton>ذخیره</SubmitButton>
      </form>
    </>
  );
}
