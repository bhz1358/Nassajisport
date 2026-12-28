import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Field, Flash, PageHead } from "../../ui";
import { ImageField, SubmitButton } from "../../ui-client";
import { cleanDoor, getDoor, saveDoor, suggestDoor } from "@/lib/admin-door";
import { requireAccess } from "@/lib/auth";
import { siteUrl } from "@/lib/bale-login";
import { file, str, withError } from "@/lib/form";
import { saveUploadAsWebp } from "@/lib/media";
import { bannerUrl, DEFAULT_BANNER, DEFAULT_LOGO, getSettings, logoUrl, saveSettings } from "@/lib/settings";
import { getShop, isShopOwner, requireShopOwner, saveShop } from "@/lib/shop";
import { SOCIAL_NETWORKS, type SocialLinks } from "@/lib/social";

export const metadata: Metadata = { title: "تنظیمات" };

const okUrl = (u: string) => !u || /^https?:\/\/\S+$/i.test(u);

async function save(fd: FormData) {
  "use server";
  await requireAccess("settings");
  const ticketsUrl = str(fd, "ticketsUrl");
  const social: SocialLinks = {};
  for (const n of SOCIAL_NETWORKS) {
    const v = str(fd, `social_${n.key}`);
    if (v) social[n.key] = v;
  }
  const bad = [ticketsUrl, ...Object.values(social)].find((u) => !okUrl(u ?? ""));
  if (bad !== undefined) redirect(withError("/admin/settings/", `آدرس «${bad}» درست نیست؛ آدرس‌ها باید با https:// شروع شوند.`));
  const s = getSettings();
  // New logos are converted to WebP; clearing the field brings back the default logo.
  let logo = str(fd, "logo") || undefined;
  const upload = file(fd, "logoFile");
  if (upload) {
    try {
      logo = await saveUploadAsWebp(upload, 512);
    } catch (e) {
      redirect(withError("/admin/settings/", (e as Error).message));
    }
  }
  // The home banner: a new upload keeps its width (up to 2400 px); clearing it brings back the default.
  let banner = str(fd, "banner") || undefined;
  const bannerUpload = file(fd, "bannerFile");
  if (bannerUpload) {
    try {
      banner = await saveUploadAsWebp(bannerUpload, 2400);
    } catch (e) {
      redirect(withError("/admin/settings/", (e as Error).message));
    }
  }
  saveSettings({
    ...s,
    homeBanner: { image: banner === DEFAULT_BANNER ? undefined : banner, hidden: fd.get("bannerShow") !== "on" },
    logo: logo === DEFAULT_LOGO ? undefined : logo,
    title: str(fd, "title") || s.title,
    description: str(fd, "description"),
    ticketsUrl,
    messagesDirect: fd.get("messagesReview") === "on" ? undefined : true,
    social,
  });
  redirect("/admin/settings/?ok=saved");
}

async function changeDoor(fd: FormData) {
  "use server";
  await requireAccess("settings");
  if (fd.get("do") === "off") saveDoor(undefined);
  else {
    const r = cleanDoor(str(fd, "door"));
    if ("error" in r) redirect(withError("/admin/settings/", r.error));
    saveDoor(r.name);
  }
  redirect(`/admin/settings/?ok=${encodeURIComponent("آدرس ورود پنل عوض شد؛ آدرس تازه را در کادر «آدرس ورود به پنل» ببینید و ذخیره کنید.")}`);
}

async function switchShop(fd: FormData) {
  "use server";
  await requireShopOwner();
  saveShop({ open: fd.get("do") === "on" || undefined });
  redirect("/admin/settings/?ok=saved#shop");
}

/** The shop for everyone or for its owner only; other admins don't see this card. */
function ShopCard() {
  const on = !!getShop().open;
  return (
    <form action={switchShop} className="a-card a-form-narrow" id="shop">
      <strong>فروشگاه</strong>
      <p className="a-hint">
        {on
          ? "🟢 فروشگاه فعال است: همه آن را در منوی سایت و اپلیکیشن می‌بینند و می‌توانند سفارش بدهند."
          : "🔒 فروشگاه غیرفعال است: در منو نیست و بازدیدکننده‌ها «صفحه پیدا نشد» می‌بینند. فقط شما با همین مرورگر آن را می‌بینید."}
        <br />
        کالاها و سفارش‌ها با غیرفعال کردن پاک نمی‌شوند. این کارت را فقط شما می‌بینید.
      </p>
      <SubmitButton name="do" value={on ? "off" : "on"} className={on ? "a-btn" : undefined} confirm={on ? "فروشگاه برای بازدیدکننده‌ها بسته شود؟" : "فروشگاه برای همه باز شود؟"}>
        {on ? "غیرفعال کردن فروشگاه" : "فعال کردن فروشگاه"}
      </SubmitButton>
    </form>
  );
}

/** Moves the panel's sign-in page away from /admin/ (lib/admin-door.ts). */
function DoorCard() {
  const door = getDoor();
  const base = `${siteUrl()}/panel/`;
  // The panel's font draws 27 as ۲۷; an address must show its real letters.
  const mono = { fontFamily: "ui-monospace, Consolas, monospace" };
  return (
    <form action={changeDoor} className="a-card a-form-narrow" id="door">
      <strong>آدرس ورود به پنل</strong>
      {door ? (
        <p className="a-hint">
          ✅ ورود پنل فقط از این آدرس است: <a href={`${base}${door}/`} dir="ltr" style={mono}>{`${base}${door}/`}</a>
          <br />
          آن را در مرورگر خود ذخیره (Bookmark) کنید و فقط به همکاران پنل بدهید. آدرس /admin/ برای کسی که وارد نشده «صفحه پیدا نشد» نشان می‌دهد.
        </p>
      ) : (
        <p className="a-hint">
          الان ورود پنل در آدرس معمول /admin/ است. یک نام انتخاب کنید (یا همین پیشنهاد را نگه دارید) و ذخیره کنید؛ از آن به بعد ورود فقط از آدرس تازه ممکن است و /admin/
          برای کسی که وارد نشده «صفحه پیدا نشد» نشان می‌دهد.
        </p>
      )}
      <Field label="نام آدرس" hint={`آدرس کامل: ${base}نام/ — ۶ تا ۴۰ حرف انگلیسی، عدد یا خط تیره`}>
        <input name="door" defaultValue={door ?? suggestDoor()} dir="ltr" style={mono} maxLength={100} autoComplete="off" />
      </Field>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
        <SubmitButton name="do" value="save" confirm="آدرس ورود پنل عوض شود؟ آدرس قبلی دیگر کار نمی‌کند.">
          ذخیرهٔ آدرس ورود
        </SubmitButton>
        {door && (
          <SubmitButton name="do" value="off" className="a-btn" confirm="ورود پنل به آدرس معمول /admin/ برگردد؟">
            برگشت به /admin/
          </SubmitButton>
        )}
      </div>
    </form>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  await requireAccess("settings");
  const s = getSettings();
  return (
    <>
      <PageHead title="تنظیمات سایت" />
      <Flash searchParams={searchParams} />
      <form action={save} className="a-card a-form-narrow">
        <ImageField name="logo" defaultValue={logoUrl(s)} label="لوگو" />
        <p className="a-hint">عکس بارگذاری‌شده خودکار به WebP تبدیل می‌شود. بهترین نتیجه: لوگوی مربعی با پس‌زمینه‌ی شفاف. برای برگشت به لوگوی پیش‌فرض، عکس را حذف و ذخیره کنید.</p>
        <Field label="نام سایت">
          <input name="title" defaultValue={s.title} required />
        </Field>
        <Field label="توضیح کوتاه" hint="زیر نام سایت، در پانویس و در نتایج گوگل">
          <input name="description" defaultValue={s.description} />
        </Field>
        <Field label="لینک خرید بلیت" hint="خالی بماند، دکمه‌ی خرید بلیت نمایش داده نمی‌شود">
          <input name="ticketsUrl" defaultValue={s.ticketsUrl} dir="ltr" placeholder="https://" />
        </Field>
        <fieldset className="a-fieldset">
          <legend>عکس پشت نوار مسابقه (صفحهٔ اول)</legend>
          <p className="a-hint">کم‌رنگ پشت دیدار بعدی یا نتیجهٔ بازی دیده می‌شود و هنگام اشتراک‌گذاری لینک سایت هم همین عکس می‌آید. عکسی به اندازهٔ ۲۰۰۰ در ۶۶۷ پیکسل مناسب است. برای برگشت به عکس پیش‌فرض (هواداران نساجی)، عکس را حذف و ذخیره کنید.</p>
          <label className="a-check">
            <input type="checkbox" name="bannerShow" defaultChecked={!s.homeBanner?.hidden} /> عکس پشت نوار مسابقه نمایش داده شود
          </label>
          <ImageField name="banner" defaultValue={bannerUrl(s)} label="عکس" />
        </fieldset>
        <fieldset className="a-fieldset" id="messages">
          <legend>پیام به تیم</legend>
          <label className="a-check">
            <input type="checkbox" name="messagesReview" defaultChecked={!s.messagesDirect} /> پیام‌ها قبل از انتشار تأیید من را لازم دارند
          </label>
          <p className="a-hint">اگر خاموش باشد، پیام هواداران مستقیم منتشر می‌شود. فحش و توهین در هر دو حالت خودکار رد می‌شود و پیام دارای لینک، شماره یا آیدی همیشه منتظر تأیید می‌ماند.</p>
        </fieldset>
        <fieldset className="a-fieldset">
          <legend>شبکه‌های اجتماعی</legend>
          <p className="a-hint">آیکون هر شبکه‌ای که لینک داشته باشد در بالای سایت، پایین سایت و صفحه‌ی «ارتباط با ما» نمایش داده می‌شود. برای حذف، لینک را پاک کنید.</p>
          {SOCIAL_NETWORKS.map((n) => (
            <Field key={n.key} label={n.label}>
              <input name={`social_${n.key}`} defaultValue={s.social[n.key] ?? ""} dir="ltr" placeholder={n.placeholder} />
            </Field>
          ))}
        </fieldset>
        <SubmitButton>ذخیره</SubmitButton>
      </form>
      {(await isShopOwner()) && <ShopCard />}
      <DoorCard />
    </>
  );
}
