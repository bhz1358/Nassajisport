// The shop: products, carts and orders. Until it is opened, only its owner sees it, and only the
// owner manages it, whatever other admins the panel has (deploy/shop-owner.sh chooses the owner).

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { currentUser, getUsers, requireAccess, secureCookies } from "./auth";
import { hasBaleToken, sendBale, siteUrl } from "./bale-login";
import { fanChat, getFans, type Fan } from "./fans";
import { faNum } from "./format";
import { getRecipients } from "./owner-chat";
import { roleOf } from "./roles";
import { cartLines, CATEGORIES, MAX_UNPAID, moveStock, NEXT, orderNo, readCart, totals, type CartItem, type Contact, type Order, type OrderStatus, type Product, type ShopSettings } from "./shop-rules";
import { readStore, UPLOADS_DIR, writeStore } from "./store";
import { hasTelegramLogin, sendTelegram } from "./telegram-login";

/* ---------- who may see it ---------- */

/** The owner's panel account. While nobody is chosen, the panel's only general admin becomes it. */
export function shopOwner(): string | undefined {
  const users = getUsers();
  const { username } = readStore<{ username?: string }>("shop-owner", () => ({}));
  if (username) return users.some((u) => u.username === username) ? username : undefined;
  const admins = users.filter((u) => roleOf(u) === "admin");
  if (admins.length !== 1) return undefined;
  writeStore("shop-owner", { username: admins[0].username });
  return admins[0].username;
}
export const isShopOwner = async () => {
  const me = await currentUser();
  return !!me && me === shopOwner();
};
/** For every panel page and action of the shop: to anyone else it doesn't exist. */
export async function requireShopOwner() {
  const user = await requireAccess();
  if (user.username !== shopOwner()) notFound();
  return user;
}
export const shopOpen = () => !!getShop().open;
export const canSeeShop = async () => shopOpen() || (await isShopOwner());

/* ---------- products ---------- */

export const getShop = (): ShopSettings => ({ categories: CATEGORIES, shipping: 0, freeFrom: 0, ...readStore<Partial<ShopSettings>>("shop", () => ({})) });
export const saveShop = (patch: Partial<ShopSettings>) => writeStore("shop", { ...getShop(), ...patch });
export const getProducts = () => readStore<Product[]>("shop-products", () => []);
export const saveProducts = (list: Product[]) => writeStore("shop-products", list);
export const newId = () => crypto.randomBytes(5).toString("hex");

const PHOTOS = path.join(UPLOADS_DIR, "shop");
export async function savePhoto(file: File): Promise<string> {
  if (file.size > 15 * 1024 * 1024) throw new Error("حجم هر عکس باید کمتر از ۱۵ مگابایت باشد.");
  let out: Buffer;
  try {
    const sharp = (await import("sharp")).default;
    out = await sharp(Buffer.from(await file.arrayBuffer()), { limitInputPixels: 80_000_000 }).rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 85 }).toBuffer();
  } catch {
    throw new Error(`«${file.name}» باز نشد؛ عکس JPG، PNG یا WebP بفرستید.`);
  }
  fs.mkdirSync(PHOTOS, { recursive: true });
  // The name can't be guessed: a photo isn't found before the shop opens.
  const name = `${crypto.randomBytes(12).toString("hex")}.webp`;
  fs.writeFileSync(path.join(PHOTOS, name), out);
  return `/uploads/shop/${name}`;
}
export function removePhotos(urls: string[]) {
  for (const u of urls) if (u.startsWith("/uploads/shop/")) fs.rmSync(path.join(PHOTOS, path.basename(u)), { force: true });
}

/* ---------- cart ---------- */

const CART = "ns_cart";
export const getCart = async () => readCart((await cookies()).get(CART)?.value);
/** Only in a server action. */
export async function saveCart(cart: CartItem[]) {
  (await cookies()).set(CART, JSON.stringify(cart), { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 30 * 86_400 });
}

/* ---------- orders ---------- */

export const getOrders = () => readStore<Order[]>("shop-orders", () => []);
const saveOrders = (list: Order[]) => writeStore("shop-orders", list);
export const fanOrders = (fanId: string) => getOrders().filter((o) => o.fanId === fanId);
/** Orders waiting for the owner. */
export const openOrders = () => getOrders().filter((o) => o.status === "new" || o.status === "claimed" || o.status === "paid").length;

/** Takes the goods from the stock and writes the order; a string is why it can't be. `seen`: the sum the buyer was shown. */
export function placeOrder(fan: Fan, cart: CartItem[], contact: Contact, seen: number): Order | string {
  const products = getProducts();
  const lines = cartLines(cart, products);
  if (!lines.length) return "سبد خرید خالی است.";
  if (lines.length !== cart.length || lines.some((l) => l.short)) return "موجودی بعضی کالاها عوض شده است؛ سبد خرید را ببینید و دوباره امتحان کنید.";
  const { shipping, total } = totals(lines, getShop());
  if (total !== seen) return "قیمت‌ها عوض شده است؛ مبلغ تازه را ببینید و دوباره امتحان کنید.";
  if (fanOrders(fan.id).filter((o) => o.status === "new").length >= MAX_UNPAID) return "چند سفارش پرداخت‌نشده دارید؛ اول آن‌ها را پرداخت یا لغو کنید.";
  const orders = getOrders();
  const order: Order = {
    ...contact,
    id: Math.max(1000, ...orders.map((o) => o.id)) + 1,
    fanId: fan.id,
    items: lines.map((l) => ({ pid: l.product.id, name: l.product.name, size: l.size, price: l.product.price, n: l.n })),
    shipping,
    total,
    status: "new",
    at: new Date().toISOString(),
  };
  saveProducts(moveStock(products, order.items, -1));
  saveOrders([order, ...orders]);
  return order;
}

/** Moves an order on; false when it isn't in a state for that (already done in another tab). */
export function moveOrder(id: number, to: OrderStatus, patch: Partial<Pick<Order, "payRef" | "post">> = {}, from?: OrderStatus): Order | false {
  const orders = getOrders();
  const o = orders.find((x) => x.id === id);
  if (!o || (from ? o.status !== from : !NEXT[o.status].includes(to))) return false;
  const next = { ...o, ...patch, status: to };
  if (to === "cancelled") saveProducts(moveStock(getProducts(), o.items, 1));
  saveOrders(orders.map((x) => (x.id === id ? next : x)));
  return next;
}

/* ---------- messages ---------- */

const list = (o: Order) => o.items.map((i) => `• ${i.name}${i.size ? ` (${i.size})` : ""} × ${faNum(i.n)}`).join("\n");

/** Tells the owner alone, in Telegram; the panel shows everything anyway. */
export async function tellOwner(o: Order) {
  const chat = getRecipients().find((p) => p.username === "behzadghodsi")?.chatId;
  if (!chat || !hasTelegramLogin()) return;
  const head = o.status === "claimed" ? `💳 پرداخت سفارش ${orderNo(o)} اعلام شد: ${o.payRef}` : o.status === "cancelled" ? `✖️ سفارش ${orderNo(o)} را خریدار لغو کرد.` : `🛍 سفارش تازه، شمارهٔ ${orderNo(o)}`;
  await sendTelegram(chat, `${head}\n\n${list(o)}\n\nمبلغ: ${faNum(o.total)} تومان\nخریدار: ${o.name}، ${o.phone}\nشهر: ${o.city}\n\n${siteUrl()}/admin/shop/orders/`);
}

const TO_BUYER: Partial<Record<OrderStatus, (o: Order) => string>> = {
  new: () => "پرداخت شما پیدا نشد. لطفاً شمارهٔ پیگیری را دوباره بررسی و ثبت کنید.",
  paid: () => "✅ پرداخت شما تأیید شد و سفارش در حال آماده‌سازی است.",
  sent: (o) => `📦 سفارش شما ارسال شد.${o.post ? `\nکد رهگیری پست: ${o.post}` : ""}`,
  cancelled: () => "سفارش شما لغو شد.",
};
/** Tells the buyer, by Bale or Telegram, what the owner did with the order. */
export async function tellBuyer(o: Order) {
  const text = TO_BUYER[o.status]?.(o);
  const fan = getFans().find((f) => f.id === o.fanId);
  if (!text || !fan) return;
  const msg = `فروشگاه نساجی اسپرت، سفارش ${orderNo(o)}\n\n${text}\n\n${siteUrl()}/shop/orders/`;
  const tg = fan.tgChat ?? fan.tgId;
  if (hasBaleToken() && fanChat(fan)) await sendBale(fanChat(fan)!, msg);
  else if (hasTelegramLogin() && tg) await sendTelegram(tg, msg);
}
/** Not waited for: a slow bot doesn't hold the page. */
export const quietly = (p: Promise<void>) => void p.catch((e) => console.error("shop message:", (e as Error).message));
