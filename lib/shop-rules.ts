// The shop's rules without any storage, so they are tested directly.

import { latinDigits, normalizePhone } from "./predict-score.ts";

export type Size = { /** "" when the product has a single size. */ label: string; stock: number };
export type Product = {
  id: string;
  name: string;
  category: string;
  /** Toman. */
  price: number;
  /** The price before a discount. */
  was?: number;
  text?: string;
  photos: string[];
  sizes: Size[];
  hidden?: boolean;
  at: string;
};
/** product id, size, how many */
export type CartItem = [string, string, number];
export type OrderStatus = "new" | "claimed" | "paid" | "sent" | "cancelled";
export type Contact = { name: string; phone: string; city: string; address: string; postal: string; note?: string };
export type Order = Contact & {
  id: number;
  fanId: string;
  items: { pid: string; name: string; size: string; price: number; n: number }[];
  shipping: number;
  total: number;
  status: OrderStatus;
  at: string;
  /** What the buyer wrote about the payment (tracking number, last digits of the card). */
  payRef?: string;
  /** Post tracking code. */
  post?: string;
};
export type ShopSettings = {
  open?: boolean;
  categories: string[];
  card?: string;
  cardName?: string;
  shipping: number;
  /** Free shipping from this sum; 0: never. */
  freeFrom: number;
  /** Shown to buyers: delivery time, returns, contact. */
  note?: string;
};

export const CATEGORIES = ["پیراهن و کیت", "شال گردن", "کلاه", "جوراب", "گرمکن و سویشرت", "پرچم و هدیه"];
export const MAX_EACH = 10;
export const MAX_LINES = 20;
export const MAX_UNPAID = 3;

export const STATUS: Record<OrderStatus, string> = {
  new: "در انتظار پرداخت",
  claimed: "پرداخت در حال بررسی",
  paid: "پرداخت تأیید شد؛ در حال آماده‌سازی",
  sent: "ارسال شد",
  cancelled: "لغو شد",
};
/** Where the owner may move an order. */
export const NEXT: Record<OrderStatus, OrderStatus[]> = {
  new: ["paid", "cancelled"],
  claimed: ["paid", "new", "cancelled"],
  paid: ["sent", "cancelled"],
  sent: [],
  cancelled: [],
};

/** «M: 5» on each line, or one number for a product without sizes. A string says what is wrong. */
export function parseSizes(raw: string): Size[] | string {
  const lines = latinDigits(raw).split("\n").map((l) => l.trim()).filter(Boolean);
  if (!lines.length) return "موجودی را بنویسید.";
  if (lines.length === 1 && /^\d{1,5}$/.test(lines[0])) return [{ label: "", stock: Number(lines[0]) }];
  const out: Size[] = [];
  for (const l of lines) {
    const m = l.match(/^(.{1,20}?)\s*[:=]\s*(\d{1,5})$/);
    if (!m) return `این خط را به شکل «M: 5» بنویسید: ${l.slice(0, 40)}`;
    if (out.some((s) => s.label === m[1])) return `سایز «${m[1]}» دو بار نوشته شده است.`;
    out.push({ label: m[1], stock: Number(m[2]) });
  }
  return out;
}
export const sizesText = (sizes: Size[]) => sizes.map((s) => (s.label ? `${s.label}: ${s.stock}` : String(s.stock))).join("\n");

/**
 * The edited sizes, but a number the owner didn't touch stays what it is now: something may have
 * been sold while the form was open.
 */
export function mergeStock(edited: Size[], shown: Size[], now: Size[]): Size[] {
  return edited.map((e) => {
    const s = shown.find((x) => x.label === e.label);
    const n = now.find((x) => x.label === e.label);
    return s && n && s.stock === e.stock ? { ...e, stock: n.stock } : e;
  });
}

/** «۱۰۰۱», without a thousands sign. */
export const orderNo = (o: { id: number }) => o.id.toLocaleString("fa-IR", { useGrouping: false });

export const inStock = (p: Product) => p.sizes.some((s) => s.stock > 0);

/** A cart from its cookie; anything odd is left out. */
export function readCart(raw: string | undefined): CartItem[] {
  let v: unknown;
  try {
    v = JSON.parse(raw ?? "[]");
  } catch {
    return [];
  }
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is CartItem => Array.isArray(x) && typeof x[0] === "string" && typeof x[1] === "string" && Number.isInteger(x[2]) && x[2] > 0 && x[2] <= MAX_EACH)
    .slice(0, MAX_LINES);
}
/** The cart with this many of a product (0 takes it out). */
export function setLine(cart: CartItem[], pid: string, size: string, n: number): CartItem[] {
  const count = Math.max(0, Math.min(MAX_EACH, Math.trunc(n) || 0));
  const i = cart.findIndex((c) => c[0] === pid && c[1] === size);
  if (i < 0) return count && cart.length < MAX_LINES ? [...cart, [pid, size, count]] : cart;
  return cart.flatMap((c, k): CartItem[] => (k !== i ? [c] : count ? [[pid, size, count]] : []));
}

export type Line = { product: Product; size: string; n: number; /** Fewer are left than asked for. */ short: boolean };
/** The cart with today's products; what is no longer sold is left out. */
export function cartLines(cart: CartItem[], products: Product[]): Line[] {
  return cart.flatMap(([pid, size, n]) => {
    const product = products.find((p) => p.id === pid && !p.hidden);
    const s = product?.sizes.find((x) => x.label === size);
    return product && s ? [{ product, size, n, short: s.stock < n }] : [];
  });
}
export function totals(lines: Line[], s: Pick<ShopSettings, "shipping" | "freeFrom">) {
  const goods = lines.reduce((sum, l) => sum + l.product.price * l.n, 0);
  const shipping = !lines.length || (s.freeFrom > 0 && goods >= s.freeFrom) ? 0 : s.shipping;
  return { goods, shipping, total: goods + shipping };
}

/** The products after an order took its share (dir -1) or gave it back (dir 1). */
export const moveStock = (products: Product[], items: Order["items"], dir: 1 | -1): Product[] =>
  products.map((p) => {
    const mine = items.filter((i) => i.pid === p.id);
    return mine.length ? { ...p, sizes: p.sizes.map((s) => ({ ...s, stock: Math.max(0, s.stock + dir * mine.filter((i) => i.size === s.label).reduce((a, i) => a + i.n, 0)) })) } : p;
  });

/** Cleans what the buyer wrote; a string is what must be corrected. */
export function checkContact(c: Contact): Contact | string {
  const line = (v: string, max: number) => v.replace(/\s+/g, " ").trim().slice(0, max);
  const phone = normalizePhone(c.phone);
  const postal = latinDigits(c.postal).replace(/\D/g, "");
  const out = { name: line(c.name, 60), phone: phone ?? "", city: line(c.city, 60), address: line(c.address, 400), postal, note: line(c.note ?? "", 300) || undefined };
  if (out.name.length < 3) return "نام و نام خانوادگی گیرنده را بنویسید.";
  if (!phone) return "شمارهٔ موبایل گیرنده درست نیست.";
  if (out.city.length < 2) return "استان و شهر را بنویسید.";
  if (out.address.length < 10) return "نشانی را کامل‌تر بنویسید.";
  if (postal.length !== 10) return "کد پستی باید ۱۰ رقم باشد.";
  return out;
}
