import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getProducts, getShop, requireShopOwner } from "@/lib/shop";
import { sizesText } from "@/lib/shop-rules";
import { Field, Flash, PageHead } from "../../../ui";
import { SubmitButton } from "../../../ui-client";
import { removeProduct, saveProduct } from "../actions";

export const metadata: Metadata = { title: "کالا" };
export const dynamic = "force-dynamic";

export default async function ProductAdmin({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string>> }) {
  await requireShopOwner();
  const { id } = await params;
  const p = getProducts().find((x) => x.id === id);
  if (!p && id !== "new") notFound();
  const categories = [...new Set([...getShop().categories, ...(p ? [p.category] : [])])];
  const sizes = p ? sizesText(p.sizes) : "";
  return (
    <>
      <PageHead title={p ? p.name : "کالای تازه"} back="/admin/shop/" />
      <Flash searchParams={searchParams} />
      <form action={saveProduct} className="a-card">
        <input type="hidden" name="id" value={p?.id ?? ""} />
        <input type="hidden" name="shown" value={sizes} />
        <div className="a-grid-fields">
          <Field label="نام کالا"><input name="name" defaultValue={p?.name} required maxLength={100} placeholder="پیراهن اول نساجی ۱۴۰۵" /></Field>
          <Field label="دسته"><select name="category" defaultValue={p?.category}>{categories.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="قیمت (تومان)"><input name="price" defaultValue={p?.price} required dir="ltr" inputMode="numeric" /></Field>
          <Field label="قیمت پیش از تخفیف" hint="دلخواه؛ خط‌خورده نشان داده می‌شود"><input name="was" defaultValue={p?.was} dir="ltr" inputMode="numeric" /></Field>
        </div>
        <Field label="سایز و موجودی" hint="هر خط یک سایز، مثل «M: 5». اگر کالا سایز ندارد فقط تعداد را بنویسید، مثل 20."><textarea name="sizes" rows={5} defaultValue={sizes} required placeholder={"S: 3\nM: 5\nL: 4"} /></Field>
        <Field label="توضیح" hint="جنس، رنگ، راهنمای سایز"><textarea name="text" rows={5} defaultValue={p?.text} maxLength={2000} /></Field>
        {p && p.photos.length > 0 && (
          <div className="a-shop-photos">
            {p.photos.map((x, i) => (
              <div key={x}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`${x}?w=320`} alt="" />
                <label className="a-check"><input type="radio" name="first" value={x} defaultChecked={!i} /> عکس اصلی</label>
                <label className="a-check"><input type="checkbox" name="drop" value={x} /> حذف</label>
              </div>
            ))}
          </div>
        )}
        <Field label={p ? "افزودن عکس" : "عکس‌ها"} hint="تا ۸ عکس با هم؛ هر کدام کمتر از ۱۵ مگابایت و روی هم کمتر از ۶۰"><input type="file" name="photos" multiple accept="image/jpeg,image/png,image/webp,image/avif" /></Field>
        <label className="a-check" style={{ marginBottom: 12 }}><input type="checkbox" name="hidden" defaultChecked={!!p?.hidden} /> در فروشگاه نشان داده نشود</label>
        <SubmitButton>ذخیره</SubmitButton>
      </form>
      {p && (
        <form action={removeProduct} className="a-card">
          <input type="hidden" name="id" value={p.id} />
          <SubmitButton className="a-btn a-btn-danger" confirm={`«${p.name}» و عکس‌هایش حذف شود؟ سفارش‌های قبلی می‌مانند.`} pendingText="در حال حذف…">حذف کالا</SubmitButton>
        </form>
      )}
    </>
  );
}
