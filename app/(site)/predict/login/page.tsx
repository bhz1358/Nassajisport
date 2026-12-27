import { getTr, getRedirect, type Go } from "@/lib/i18n/server";
import type { Metadata } from "next";
import { headerUrl } from "@/lib/form";
import { currentFan } from "@/lib/fans";
import { hasBaleToken } from "@/lib/bale-login";
import { telegramLoginUsable } from "@/lib/telegram-login";
import { smsUsable } from "@/lib/sms-login";
import { BaleLogin } from "./BaleLogin";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return { title: tr("ورود به مسابقهٔ پیش‌بینی"), robots: { index: false } };
}

export default async function PredictLogin({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const sp = await searchParams;
  const raw = sp.next ?? "/predict/";
  const next = raw.startsWith("/") && !raw.startsWith("//") ? raw : "/predict/";
  if (await currentFan()) redirect(headerUrl(next));
  const tg = telegramLoginUsable();
  const sms = smsUsable();
  // Bale stays the default; Telegram is added when its bot is set up.
  const via: ("bale" | "telegram")[] = tg && !hasBaleToken() ? ["telegram"] : tg ? ["bale", "telegram"] : hasBaleToken() || !sms ? ["bale"] : [];
  const names = via.length > 1 ? tr("پیام‌رسان «بله» یا «تلگرام»") : via[0] === "telegram" ? tr("تلگرام") : tr("پیام‌رسان «بله»");
  return (
    <div className="predict-login panel">
      <h1>{tr("ورود به مسابقهٔ پیش‌بینی")}</h1>
      <p>{sms ? tr("شمارهٔ موبایل خود را از یکی از راه‌های زیر تأیید کنید؛ چند ثانیه طول می‌کشد و رمز عبور لازم نیست.") : tr.rich("با حساب {0} در چند ثانیه وارد شوید؛ بدون پیامک و بدون رمز عبور.", names)}</p>
      {sp.expired && <p className="form-error">{tr("لینک ورود منقضی شده یا قبلاً استفاده شده است؛ دوباره وارد شوید.")}</p>}
      <BaleLogin next={next} via={via} sms={sms} />
    </div>
  );
}
