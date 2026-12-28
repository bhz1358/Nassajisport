import { getTr, getRedirect, type Go } from "@/lib/i18n/server";
import type { Metadata } from "next";
import Link from "@/lib/i18n/client";
import { currentFan, isRegistered } from "@/lib/fans";
import { deleteAvatar, logoutFan, saveProfile, toggleRemind, uploadAvatar } from "../actions";
import { FanAvatar, Notice } from "../ui";
import { PhotoPicker } from "../PhotoPicker";
import { hostState, voiceOn } from "@/lib/voice";
import { VOICE_NAME } from "@/lib/voice-rules";
import { AskHost } from "../../rooms/lobby";

export async function generateMetadata(): Promise<Metadata> {
  const tr = await getTr();
  return { title: tr("پروفایل من"), robots: { index: false } };
}

export default async function PredictMe({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const redirect: Go = await getRedirect();
  const tr = await getTr();
  const sp = await searchParams;
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/?next=/predict/me/");
  const registered = isRegistered(fan);
  const asking = hostState(fan.id);
  return (
    <div className="predict-login panel">
      <h1>{registered ? tr("پروفایل من") : tr("ثبت‌نام 🎉")}</h1>
      <p>
        {registered
          ? tr("مشخصات و عکسی که در جدول‌های مسابقه دیده می‌شود.")
          : tr("فقط یک قدم مانده: نام و نام خانوادگی‌تان را بنویسید و «ثبت‌نام» را بزنید. عکس پروفایل دلخواه است.")}
      </p>
      <Notice sp={sp} />
      <form action={saveProfile} className="predict-profile">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        {!registered && <input type="hidden" name="welcome" value="1" />}
        <label>
          <span>{tr.rich("نام {0}", <b className="req">*</b>)}</span>
          <input name="firstName" defaultValue={fan.firstName ?? ""} placeholder={tr("مثلاً علی")} maxLength={30} minLength={2} required autoComplete="given-name" autoFocus={!registered} />
        </label>
        <label>
          <span>{tr.rich("نام خانوادگی {0}", <b className="req">*</b>)}</span>
          <input name="lastName" defaultValue={fan.lastName ?? ""} placeholder={tr("مثلاً رضایی")} maxLength={30} minLength={2} required autoComplete="family-name" />
        </label>
        <label>
          <span>{tr.rich("نام نمایشی {0}", <small className="muted">{tr("(دلخواه؛ در جدول مسابقه دیده می‌شود)")}</small>)}</span>
          <input name="name" defaultValue={fan.named ? fan.name : ""} placeholder={tr("خالی بماند: نام و نام خانوادگی")} maxLength={20} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">{registered ? tr("ذخیرهٔ مشخصات") : tr("ثبت‌نام")}</button>
        <p className="muted predict-photo-hint">{tr("🔒 شماره و نام کامل شما فقط نزد مدیر سایت است و در سایت نمایش داده نمی‌شود.")}</p>
      </form>
      <div className="predict-photo">
        <FanAvatar name={fan.name} src={fan.avatar} size={96} />
        <div>
          <form action={uploadAvatar} className="predict-photo-form">
            <label htmlFor="photo">{tr.rich("عکس پروفایل {0}", <small className="muted">{tr("(دلخواه)")}</small>)}</label>
            <PhotoPicker label={fan.avatar ? tr("عوض کردن عکس") : tr("انتخاب عکس")} />
          </form>
          {fan.avatar && (
            <form action={deleteAvatar}>
              <button type="submit" className="predict-link-btn">{tr("حذف عکس")}</button>
            </form>
          )}
          <p className="muted predict-photo-hint">{tr("عکس مربعی بریده می‌شود و کنار نام شما در جدول‌ها و صفحهٔ اول نمایش داده می‌شود. عکس نامناسب حذف و حساب غیرفعال می‌شود.")}</p>
        </div>
      </div>
      {registered && (
      <form action={toggleRemind} className="predict-remind">
        <label>
          <input type="checkbox" name="remind" defaultChecked={fan.remind !== false} />
          <span>
            <b>{tr.rich("یادآوری در {0}", fan.baleId || fan.baleChat ? tr("بله") : fan.tgId || fan.tgChat || !fan.sms ? tr("تلگرام") : tr("پیامک"))}</b>
            <small>{fan.baleId || fan.baleChat || fan.tgId || fan.tgChat ? tr("۲ ساعت پیش از بازی‌هایی که پیش‌بینی نکرده‌اید، و امتیاز و رتبه‌تان بعد از هر هفته.") : ""}{voiceOn() && <> {tr("دعوت به اتاق‌های صوتی هم با همین گزینه می‌آید.")}</>}</small>
          </span>
        </label>
        <button type="submit" className="btn btn-sm btn-outline">{tr("ذخیره")}</button>
      </form>
      )}
      {registered && voiceOn() && (
        <div className="predict-remind vme">
          <b>{tr("{0} (اتاق صوتی)", tr(VOICE_NAME))}</b>
          {asking === "host" ? (
            <>
              <small>{tr("شما اجازهٔ ساختن اتاق دارید.")}</small>
              <Link href="/rooms/" className="btn btn-sm btn-outline">{tr("ساختن اتاق")}</Link>
            </>
          ) : (
            <>
              <small>{tr("می‌خواهید اتاق خودتان را بسازید و با هواداران حرف بزنید؟ درخواست بدهید تا مدیر سایت بررسی کند.")}</small>
              <AskHost state={asking} />
            </>
          )}
        </div>
      )}
      <div className="predict-me-links">
        <Link href="/predict/">{tr("بازگشت به مسابقه")}</Link>
        <form action={logoutFan}><button type="submit" className="btn-logout">{tr("↩️ خروج از حساب")}</button></form>
      </div>
    </div>
  );
}
