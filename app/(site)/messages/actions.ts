"use server";

import crypto from "node:crypto";
import { cookies, headers } from "next/headers";
import { getTr } from "@/lib/i18n/server";
import { secureCookies } from "@/lib/auth";
import { badWord } from "@/lib/bad-words";
import { clientIp, isSharedIp } from "@/lib/client-ip";
import { hashIp } from "@/lib/comments";
import { addMessage, sentToday, toggleLike } from "@/lib/fan-wall";
import { MAX_CITY, MAX_MESSAGE, messageLength, tidyMessage } from "@/lib/fan-wall-rules";
import { currentFan, isRegistered } from "@/lib/fans";
import { getSquad } from "@/lib/squad";
import { LIKE_COOKIE } from "./visitor";

export type SendState = { error?: string; sent?: "pending" | "published" };

export async function sendMessage(_: SendState, fd: FormData): Promise<SendState> {
  const tr = await getTr();
  const fan = await currentFan();
  if (!fan || !isRegistered(fan)) return { error: tr("اول وارد حساب هواداری خود شوید.") };
  const text = tidyMessage(String(fd.get("text") ?? ""));
  const city = tidyMessage(String(fd.get("city") ?? "")).slice(0, MAX_CITY);
  const to = String(fd.get("to") ?? "team");
  if (messageLength(text) < 3) return { error: tr("پیام خیلی کوتاه است.") };
  if (messageLength(text) > MAX_MESSAGE) return { error: tr("پیام حداکثر {0} حرف باشد.", tr.num(MAX_MESSAGE)) };
  if (to !== "team" && to !== "coach" && !getSquad().players.some((p) => p.slug === to)) return { error: tr("گیرندهٔ پیام را انتخاب کنید.") };
  if (badWord(text) || badWord(city)) return { error: tr("در پیام کلمهٔ نامناسب هست و فرستاده نشد. لطفاً محترمانه بنویسید.") };
  if (sentToday(fan.id)) return { error: tr("پیام امروزتان را فرستاده‌اید؛ فردا دوباره بنویسید.") };
  const m = addMessage({ fanId: fan.id, name: fan.name, ...(city ? { city } : {}), to, text });
  return { sent: m.status === "published" ? "published" : "pending" };
}

/** Likes a message, or takes the like back. No account needed: the browser is remembered. */
export async function likeMessage(id: string): Promise<{ likes: number; liked: boolean } | undefined> {
  const jar = await cookies();
  const fan = await currentFan();
  let visitor = jar.get(LIKE_COOKIE)?.value;
  if (!visitor || !/^v[0-9a-f]{24}$/.test(visitor)) {
    visitor = `v${crypto.randomBytes(12).toString("hex")}`;
    jar.set(LIKE_COOKIE, visitor, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 365 * 86_400 });
  }
  const ip = clientIp(await headers());
  return toggleLike(String(id), fan ? [fan.id, visitor] : [visitor], fan || isSharedIp(ip) ? undefined : hashIp(ip));
}
