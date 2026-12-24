// The address of the panel's sign-in page. Until an admin chooses one in the panel it is
// /admin/login/. Once chosen it is /panel/<name>/, and /admin/ answers «not found» to anyone who
// isn't signed in. The name is kept only in the data folder (never in the code), and nothing
// shown to visitors may mention it. Lost it? sudo bash deploy/admin-address.sh

import crypto from "node:crypto";
import { readStore, writeStore } from "./store.ts";

export const getDoor = () => readStore<{ name?: string }>("admin-door", () => ({})).name;
export const saveDoor = (name: string | undefined) => writeStore("admin-door", name ? { name } : {});

/** For signed-in users and for those who already came through the right address. */
export const loginPath = () => {
  const name = getDoor();
  return name ? `/panel/${name}/` : "/admin/login/";
};

export function isDoor(name: unknown): boolean {
  const door = getDoor();
  if (!door || typeof name !== "string") return false;
  const h = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(h(name), h(door));
}

const EASY = /^(admin|administrator|login|panel|modir|manager|dashboard|nassaji|nassajisport|sport|wp|test|user)[-0-9]*$/;

/** Reads the name typed in the panel; `error` says what is wrong with it. */
export function cleanDoor(v: string): { name: string } | { error: string } {
  const name = v.trim().replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).toLowerCase().replace(/^.*\/panel\//, "").replace(/^\/+|\/+$/g, "");
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(name)) return { error: "نام آدرس فقط حروف انگلیسی، عدد و خط تیره باشد؛ مثل my-door-27." };
  if (name.length < 6 || name.length > 40) return { error: "نام آدرس بین ۶ تا ۴۰ حرف باشد." };
  if (EASY.test(name)) return { error: "این نام راحت حدس زده می‌شود؛ نام دیگری انتخاب کنید." };
  return { name };
}

/** A name that can't be guessed, offered in the panel (letters only: easy to type on a Persian keyboard). */
export const suggestDoor = () => {
  const abc = "abcdefghjkmnpqrstuvwxyz";
  return Array.from({ length: 12 }, () => abc[crypto.randomInt(abc.length)]).join("");
};
