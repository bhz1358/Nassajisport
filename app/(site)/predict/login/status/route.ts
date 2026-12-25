import { getTr } from "@/lib/i18n/server";
import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { loginStatus, redeemBaleLink, rememberSiteUrl, siteUrl, startLogin, hasBaleToken } from "@/lib/bale-login";
import { fanForPhone, isRegistered, signInFan } from "@/lib/fans";
import { secureCookies } from "@/lib/auth";
import { clientIp, isSharedIp } from "@/lib/client-ip";

export const dynamic = "force-dynamic";
const COOKIE = "ns_fan_login";

// 10 new sign-ins per 10 minutes per address.
const starts = new Map<string, { n: number; until: number }>();

/** Starts a sign-in: returns the code and the bot link; the secret id goes in a cookie. */
export async function POST() {
  const tr = await getTr();
  if (!hasBaleToken()) return NextResponse.json({ error: tr("ورود با بله هنوز راه‌اندازی نشده است.") }, { status: 503 });
  const h = await headers();
  const ip = clientIp(h);
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) rememberSiteUrl(`${(h.get("x-forwarded-proto") ?? "http").split(",")[0]}://${host}`);
  const s = starts.get(ip);
  const fresh = !s || Date.now() > s.until;
  if (!isSharedIp(ip) && !fresh && s.n >= 10) return NextResponse.json({ error: tr("تعداد درخواست‌ها زیاد بود؛ چند دقیقهٔ دیگر دوباره امتحان کنید.") }, { status: 429 });
  starts.set(ip, { n: fresh ? 1 : s.n + 1, until: fresh ? Date.now() + 600_000 : s.until });
  const { id, code, link } = await startLogin();
  (await cookies()).set(COOKIE, id, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 900 });
  return NextResponse.json({ code, link });
}

/**
 * ?t=…: the one-time «back to the site» link from the bot; signs in this browser and goes on.
 * Otherwise: where the sign-in is; when the bot has the phone, signs the fan in.
 */
export async function GET(req: Request) {
  const tr = await getTr();
  const t = new URL(req.url).searchParams.get("t");
  if (t) {
    const base = siteUrl() || new URL(req.url).origin;
    const m = /^[A-Za-z0-9_-]{20,64}$/.test(t) ? redeemBaleLink(t) : null;
    if (!m) return NextResponse.redirect(`${base}/predict/login/?expired=1`, 303);
    const fan = ((m) => fanForPhone(m.phone, m.baleId, m.chatId))(m);
    if (fan.blocked) return NextResponse.redirect(`${base}/predict/login/`, 303);
    await signInFan(fan);
    return NextResponse.redirect(`${base}${isRegistered(fan) ? "/predict/" : "/predict/me/?welcome=1&next=%2Fpredict%2F"}`, 303);
  }
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (!id) return NextResponse.json({ status: "expired" });
  const r = await loginStatus(id);
  if (r.status === "done" && r.phone) {
    const fan = fanForPhone(r.phone, r.baleId, r.chatId);
    if (fan.blocked) return NextResponse.json({ status: "blocked" });
    await signInFan(fan);
    jar.delete(COOKIE);
    return NextResponse.json({ status: "done", named: isRegistered(fan) });
  }
  return NextResponse.json({ status: r.status, error: r.error ? tr("اتصال سایت به بله فعلاً برقرار نیست؛ کمی بعد دوباره امتحان کنید.") : undefined });
}
