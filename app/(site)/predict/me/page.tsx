import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { currentFan, isRegistered } from "@/lib/fans";
import { deleteAvatar, logoutFan, saveProfile, toggleRemind, uploadAvatar } from "../actions";
import { FanAvatar, Notice } from "../ui";
import { PhotoPicker } from "../PhotoPicker";

export const metadata: Metadata = { title: "پروفایل من", robots: { index: false } };

export default async function PredictMe({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = await searchParams;
  const fan = await currentFan();
  if (!fan) redirect("/predict/login/?next=/predict/me/");
  const registered = isRegistered(fan);
  return (
    <div className="predict-login panel">
      <h1>{registered ? "پروفایل من" : "ثبت‌نام 🎉"}</h1>
      <p>
        {registered
          ? "مشخصات و عکسی که در جدول‌های مسابقه دیده می‌شود."
          : "فقط یک قدم مانده: نام و نام خانوادگی‌تان را بنویسید و «ثبت‌نام» را بزنید. عکس پروفایل دلخواه است."}
      </p>
      <Notice sp={sp} />
      <form action={saveProfile} className="predict-profile">
        <input type="hidden" name="next" value={sp.next ?? ""} />
        {!registered && <input type="hidden" name="welcome" value="1" />}
        <label>
          <span>نام <b className="req">*</b></span>
          <input name="firstName" defaultValue={fan.firstName ?? ""} placeholder="مثلاً علی" maxLength={30} minLength={2} required autoComplete="given-name" autoFocus={!registered} />
        </label>
        <label>
          <span>نام خانوادگی <b className="req">*</b></span>
          <input name="lastName" defaultValue={fan.lastName ?? ""} placeholder="مثلاً رضایی" maxLength={30} minLength={2} required autoComplete="family-name" />
        </label>
        <label>
          <span>نام نمایشی <small className="muted">(دلخواه؛ در جدول مسابقه دیده می‌شود)</small></span>
          <input name="name" defaultValue={fan.named ? fan.name : ""} placeholder="خالی بماند: نام و نام خانوادگی" maxLength={20} />
        </label>
        <button type="submit" className="btn btn-primary btn-block">{registered ? "ذخیرهٔ مشخصات" : "ثبت‌نام"}</button>
        <p className="muted predict-photo-hint">🔒 شماره و نام کامل شما فقط نزد مدیر سایت است و در سایت نمایش داده نمی‌شود.</p>
      </form>
      <div className="predict-photo">
        <FanAvatar name={fan.name} src={fan.avatar} size={96} />
        <div>
          <form action={uploadAvatar} className="predict-photo-form">
            <label htmlFor="photo">عکس پروفایل <small className="muted">(دلخواه)</small></label>
            <PhotoPicker label={fan.avatar ? "عوض کردن عکس" : "انتخاب عکس"} />
          </form>
          {fan.avatar && (
            <form action={deleteAvatar}>
              <button type="submit" className="predict-link-btn">حذف عکس</button>
            </form>
          )}
          <p className="muted predict-photo-hint">عکس مربعی بریده می‌شود و کنار نام شما در جدول‌ها و صفحهٔ اول نمایش داده می‌شود. عکس نامناسب حذف و حساب غیرفعال می‌شود.</p>
        </div>
      </div>
      {registered && (
      <form action={toggleRemind} className="predict-remind">
        <label>
          <input type="checkbox" name="remind" defaultChecked={fan.remind !== false} />
          <span>
            <b>یادآوری در {fan.baleId || fan.baleChat || !(fan.tgId || fan.tgChat) ? "بله" : "تلگرام"}</b>
            <small>۲ ساعت پیش از بازی‌هایی که پیش‌بینی نکرده‌اید، و امتیاز و رتبه‌تان بعد از هر هفته.</small>
          </span>
        </label>
        <button type="submit" className="btn btn-sm btn-outline">ذخیره</button>
      </form>
      )}
      <div className="predict-me-links">
        <Link href="/predict/">بازگشت به مسابقه</Link>
        <form action={logoutFan}><button type="submit" className="btn-logout">↩️ خروج از حساب</button></form>
      </div>
    </div>
  );
}
