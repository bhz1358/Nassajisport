"use server";

import { notFound } from "next/navigation";
import { currentFan, isRegistered } from "@/lib/fans";
import { num, str } from "@/lib/form";
import { getRedirect, getTr } from "@/lib/i18n/server";
import { canSeeShop, getCart, getOrders, getProducts, moveOrder, placeOrder, quietly, saveCart, tellOwner } from "@/lib/shop";
import { checkContact, setLine, type Contact } from "@/lib/shop-rules";

async function mustSee() {
  if (!(await canSeeShop())) notFound();
}

export async function addToCart(fd: FormData) {
  await mustSee();
  const go = await getRedirect();
  const product = getProducts().find((p) => p.id === str(fd, "product") && !p.hidden);
  const size = product?.sizes.find((s) => s.label === str(fd, "size"));
  if (!product || !size?.stock) go("/shop/");
  const cart = await getCart();
  const had = cart.find((c) => c[0] === product!.id && c[1] === size!.label)?.[2] ?? 0;
  await saveCart(setLine(cart, product!.id, size!.label, Math.min(size!.stock, had + 1)));
  go("/shop/cart/");
}

export async function changeLine(fd: FormData) {
  await mustSee();
  await saveCart(setLine(await getCart(), str(fd, "product"), str(fd, "size"), num(fd, "n")));
  (await getRedirect())("/shop/cart/");
}

export type CheckoutState = { error?: string; values?: Contact };

export async function checkout(_: CheckoutState, fd: FormData): Promise<CheckoutState> {
  await mustSee();
  const tr = await getTr();
  const values: Contact = { name: str(fd, "name"), phone: str(fd, "phone"), city: str(fd, "city"), address: str(fd, "address"), postal: str(fd, "postal"), note: str(fd, "note") };
  const fan = await currentFan();
  if (!fan || !isRegistered(fan)) return { error: tr("برای ثبت سفارش وارد حساب هواداری شوید."), values };
  const contact = checkContact(values);
  if (typeof contact === "string") return { error: tr(contact), values };
  const order = placeOrder(fan, await getCart(), contact, num(fd, "total"));
  if (typeof order === "string") return { error: tr(order), values };
  await saveCart([]);
  quietly(tellOwner(order));
  return (await getRedirect())("/shop/orders/?new=1");
}

/** The signed-in fan's own order. */
async function myOrder(fd: FormData) {
  await mustSee();
  const fan = await currentFan();
  const o = fan && getOrders().find((x) => x.id === num(fd, "order") && x.fanId === fan.id);
  if (!o) notFound();
  return o;
}

export async function claimPayment(fd: FormData) {
  const o = await myOrder(fd);
  const ref = str(fd, "ref").replace(/\s+/g, " ").slice(0, 80);
  const next = ref.length >= 4 && moveOrder(o.id, "claimed", { payRef: ref }, "new");
  if (next) quietly(tellOwner(next));
  (await getRedirect())("/shop/orders/");
}

export async function cancelOrder(fd: FormData) {
  const o = await myOrder(fd);
  const next = moveOrder(o.id, "cancelled", {}, "new");
  if (next) quietly(tellOwner(next));
  (await getRedirect())("/shop/orders/");
}
