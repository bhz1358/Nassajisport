import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";
import { secureCookies } from "@/lib/auth";
import { CAPTCHA_COOKIE, checkCaptcha } from "@/lib/captcha";
import { clientIp, isSharedIp } from "@/lib/client-ip";
import { fanForPhone, isRegistered, signInFan } from "@/lib/fans";
import { getTr } from "@/lib/i18n/server";
import { latinDigits, normalizePhone } from "@/lib/predict-score";
import { checkSmsCode, smsUsable, startSmsLogin } from "@/lib/sms-login";

export const dynamic = "force-dynamic";
const COOKIE = "ns_fan_sms_login";

// 10 messages per hour per address (addresses many visitors share have the other limits only).
const starts = new Map<string, { n: number; until: number }>();

/** The number and the picture's digits: sends the code; the secret id goes in a cookie. */
export async function POST(req: Request) {
  const tr = await getTr();
  const no = (error: string, status = 400) => NextResponse.json({ error }, { status });
  if (!smsUsable()) return no(tr("ورود با پیامک فعلاً در دسترس نیست."), 503);
  const body = (await req.json().catch(() => null)) as { phone?: unknown; captcha?: unknown } | null;
  const phone = normalizePhone(String(body?.phone ?? ""));
  if (!phone) return no(tr("شمارهٔ موبایل درست نیست؛ مثل ۰۹۱۲۳۴۵۶۷۸۹ بنویسید."));
  const jar = await cookies();
  if (!checkCaptcha(jar.get(CAPTCHA_COOKIE)?.value, String(body?.captcha ?? ""))) return no(tr("عددهای عکس درست نبود؛ عددهای عکس تازه را بنویسید."));
  const ip = clientIp(await headers());
  const s = starts.get(ip);
  const fresh = !s || Date.now() > s.until;
  if (!isSharedIp(ip) && !fresh && s.n >= 10) return no(tr("تعداد درخواست‌ها زیاد بود؛ چند دقیقهٔ دیگر دوباره امتحان کنید."), 429);
  starts.set(ip, { n: fresh ? 1 : s.n + 1, until: fresh ? Date.now() + 3_600_000 : s.until });
  const r = await startSmsLogin(phone);
  if (!r.ok) {
    if (r.why === "wait") return no(tr("کد قبلی تازه فرستاده شده؛ {0} ثانیهٔ دیگر دوباره امتحان کنید.", tr.num(r.wait ?? 60)), 429);
    if (r.why === "phone") return no(tr("امروز برای این شماره چند کد فرستاده شده؛ فردا دوباره امتحان کنید یا راه دیگری انتخاب کنید."), 429);
    if (r.why === "day") return no(tr("ورود با پیامک فعلاً در دسترس نیست."), 503);
    return no(tr("پیامک فرستاده نشد؛ کمی بعد دوباره امتحان کنید یا راه دیگری انتخاب کنید."), 502);
  }
  jar.set(COOKIE, r.id, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 600 });
  return NextResponse.json({ phone });
}

/** The code from the message: signs the fan in. */
export async function PUT(req: Request) {
  const tr = await getTr();
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  const body = (await req.json().catch(() => null)) as { code?: unknown } | null;
  const code = latinDigits(String(body?.code ?? "")).replace(/\D/g, "").slice(0, 8);
  const r = id ? checkSmsCode(id, code) : { why: "expired" as const };
  if ("why" in r) {
    const error =
      r.why === "wrong" ? tr("کد درست نیست؛ دوباره بنویسید.") : r.why === "tries" ? tr("کد چند بار اشتباه نوشته شد؛ کد تازه بگیرید.") : tr("مهلت کد (۵ دقیقه) تمام شد؛ کد تازه بگیرید.");
    return NextResponse.json({ error, again: r.why !== "wrong" }, { status: 400 });
  }
  jar.delete(COOKIE);
  const fan = fanForPhone(r.phone, undefined, undefined, { sms: true });
  if (fan.blocked) return NextResponse.json({ error: tr("حساب شما در مسابقه غیرفعال شده است.") }, { status: 403 });
  await signInFan(fan);
  return NextResponse.json({ named: isRegistered(fan) });
}
