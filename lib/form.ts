import { toLatinDigits } from "./jalali.ts";

export const str = (fd: FormData, key: string) => String(fd.get(key) ?? "").trim();

/** Accepts Persian or Latin digits; empty or invalid gives `fallback`. */
export function num(fd: FormData, key: string, fallback = 0): number {
  const raw = toLatinDigits(str(fd, key));
  if (raw === "") return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export const bool = (fd: FormData, key: string) => fd.get(key) === "on" || fd.get(key) === "1";

export function file(fd: FormData, key: string): File | null {
  const f = fd.get(key);
  return f instanceof File && f.size > 0 ? f : null;
}

/** Builds "/admin/x/?error=..." so a failed action can show its message. */
export function withError(path: string, message: string) {
  const [page, hash] = path.split("#");
  return `${page}${page.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}${hash ? `#${hash}` : ""}`;
}

/**
 * An address that can go in a redirect: headers take only ASCII, so the Persian letters of a
 * post's address must be percent-encoded (what is already encoded stays as it is).
 */
export const headerUrl = (u: string) => u.toWellFormed().replace(/[^\x21-\x7e]+/g, encodeURIComponent);
