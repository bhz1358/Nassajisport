"use server";

import { redirect } from "next/navigation";
import { bool, num, str, withError } from "@/lib/form";
import { getProducts, getShop, moveOrder, newId, quietly, removePhotos, requireShopOwner, savePhoto, saveProducts, saveShop, tellBuyer } from "@/lib/shop";
import { mergeStock, parseSizes, type OrderStatus } from "@/lib/shop-rules";
import { latinDigits } from "@/lib/predict-score";

const BACK = "/admin/shop/";
/** «۱٬۲۵۰٬۰۰۰» or 1,250,000 */
const money = (fd: FormData, key: string) => Number(latinDigits(str(fd, key)).replace(/[^\d]/g, "")) || 0;

export async function saveProduct(fd: FormData) {
  await requireShopOwner();
  const id = str(fd, "id");
  const old = getProducts().find((p) => p.id === id);
  const page = `${BACK}${old ? old.id : "new"}/`;
  const name = str(fd, "name").replace(/\s+/g, " ").slice(0, 100);
  const price = money(fd, "price");
  const was = money(fd, "was");
  const sizes = parseSizes(str(fd, "sizes"));
  if (!name) redirect(withError(page, "نام کالا را بنویسید."));
  if (!price) redirect(withError(page, "قیمت را به تومان بنویسید."));
  if (typeof sizes === "string") redirect(withError(page, sizes));
  const files = fd.getAll("photos").filter((f): f is File => f instanceof File && f.size > 0).slice(0, 8);
  const added: string[] = [];
  let problem: string | undefined;
  try {
    for (const f of files) added.push(await savePhoto(f));
  } catch (e) {
    problem = (e as Error).message;
  }
  if (problem) {
    removePhotos(added);
    redirect(withError(page, problem));
  }
  const drop = new Set(fd.getAll("drop").map(String));
  // Read again: an order may have come in while the photos were being saved.
  const now = getProducts().find((p) => p.id === id);
  const shown = parseSizes(str(fd, "shown"));
  const kept = (now?.photos ?? []).filter((x) => !drop.has(x));
  const first = str(fd, "first");
  const product = {
    id: now?.id ?? newId(),
    name,
    category: str(fd, "category") || getShop().categories[0],
    price,
    was: was > price ? was : undefined,
    text: str(fd, "text").slice(0, 2000) || undefined,
    photos: [...kept].sort((a, b) => Number(b === first) - Number(a === first)).concat(added).slice(0, 12),
    sizes: now && typeof shown !== "string" ? mergeStock(sizes, shown, now.sizes) : sizes,
    hidden: bool(fd, "hidden") || undefined,
    at: now?.at ?? new Date().toISOString(),
  };
  saveProducts(now ? getProducts().map((p) => (p.id === now.id ? product : p)) : [product, ...getProducts()]);
  removePhotos((now?.photos ?? []).filter((x) => drop.has(x)));
  redirect(`${BACK}?ok=saved`);
}

export async function removeProduct(fd: FormData) {
  await requireShopOwner();
  const p = getProducts().find((x) => x.id === str(fd, "id"));
  if (p) {
    saveProducts(getProducts().filter((x) => x.id !== p.id));
    removePhotos(p.photos);
  }
  redirect(`${BACK}?ok=deleted`);
}

export async function saveSettings(fd: FormData) {
  await requireShopOwner();
  const card = latinDigits(str(fd, "card")).replace(/\D/g, "");
  if (card && card.length !== 16) redirect(withError(BACK, "شمارهٔ کارت باید ۱۶ رقم باشد."));
  const categories = [...new Set(str(fd, "categories").split("\n").map((x) => x.trim().slice(0, 40)).filter(Boolean))].slice(0, 20);
  saveShop({
    open: bool(fd, "open") || undefined,
    card: card || undefined,
    cardName: str(fd, "cardName").slice(0, 60) || undefined,
    shipping: money(fd, "shipping"),
    freeFrom: money(fd, "freeFrom"),
    note: str(fd, "note").slice(0, 2000) || undefined,
    ...(categories.length ? { categories } : {}),
  });
  redirect(`${BACK}?ok=saved`);
}

export async function changeOrder(fd: FormData) {
  await requireShopOwner();
  const page = "/admin/shop/orders/";
  const to = str(fd, "to") as OrderStatus;
  const post = str(fd, "post").slice(0, 60);
  const o = moveOrder(num(fd, "order"), to, to === "sent" && post ? { post } : {});
  if (!o) redirect(withError(page, "این سفارش دیگر در این مرحله نیست؛ صفحه را دوباره ببینید."));
  quietly(tellBuyer(o));
  redirect(`${page}?ok=saved`);
}
