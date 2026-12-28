"use client";

import { useActionState } from "react";
import { useTr } from "@/lib/i18n/client";
import type { Contact } from "@/lib/shop-rules";
import { checkout } from "../actions";

export function CheckoutForm({ total, start }: { total: number; start: Contact }) {
  const tr = useTr();
  const [state, action, pending] = useActionState(checkout, {});
  const v = state.values ?? start;
  return (
    <form action={action} className="shop-form">
      <input type="hidden" name="total" value={total} />
      <label><span>{tr("نام و نام خانوادگی گیرنده")}</span><input name="name" defaultValue={v.name} required maxLength={60} autoComplete="name" /></label>
      <label><span>{tr("شمارهٔ موبایل")}</span><input name="phone" defaultValue={v.phone} required inputMode="tel" dir="ltr" autoComplete="tel" /></label>
      <label><span>{tr("استان و شهر")}</span><input name="city" defaultValue={v.city} required maxLength={60} /></label>
      <label><span>{tr("کد پستی")}</span><input name="postal" defaultValue={v.postal} required inputMode="numeric" dir="ltr" maxLength={12} autoComplete="postal-code" /></label>
      <label className="is-wide"><span>{tr("نشانی کامل")}</span><textarea name="address" defaultValue={v.address} required rows={3} maxLength={400} /></label>
      <label className="is-wide"><span>{tr("توضیح (دلخواه)")}</span><textarea name="note" defaultValue={v.note} rows={2} maxLength={300} /></label>
      {state.error && <p className="shop-warn is-wide" role="alert">{state.error}</p>}
      <button className="btn btn-primary btn-block is-wide" disabled={pending}>{pending ? tr("در حال ثبت…") : tr("ثبت سفارش")}</button>
    </form>
  );
}
