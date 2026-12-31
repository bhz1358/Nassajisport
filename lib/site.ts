// Menu items point at category slugs. The slugs are placeholders until the
// real WordPress export is imported; then they are matched to the old site.
export const NAV: { label: string; href: string }[] = [
  { label: "خانه", href: "/" },
  { label: "اخبار", href: "/category/news/" },
  { label: "تیم", href: "/team/" },
  { label: "جدول و نتایج", href: "/league/" },
  { label: "چندرسانه‌ای", href: "/category/video/" },
  { label: "تحلیل", href: "/category/review/" },
  { label: "نشست خبری", href: "/category/press-conference/" },
  { label: "روایات نیمه شب", href: "/category/midnight-stories/" },
  { label: "پیام به تیم", href: "/messages/" },
  { label: "خبرنگار هوادار", href: "/fan-reporter/" },
  { label: "نساجی‌شناسی", href: "/quiz/" },
  { label: "بازی پنالتی", href: "/penalty/" },
  { label: "جدول نساجی", href: "/crossword/" },
  { label: "ارتباط با ما", href: "/contact/" },
];

/** Footer: every section, including the ones that don't fit in the header. */
export const FOOTER_NAV: { label: string; href: string }[] = [
  ...NAV.slice(1),
  { label: "تیم پایه", href: "/category/youth/" },
  { label: "مقاله", href: "/category/article/" },
  { label: "جام حذفی", href: "/category/hazfi-cup/" },
  { label: "جست‌وجو", href: "/search/" },
];

export const HOME_TEAM = "نساجی مازندران";
/** Shown under the logo in the header. */
export const FOUNDED = "۱۳۸۶";
/** Contact page: phone and WhatsApp. */
export const CONTACT_PHONE = "09391241001";
/** The same number in its international form: 989391241001. */
export const CONTACT_INTL = CONTACT_PHONE.replace(/^0/, "98");
export const WHATSAPP_URL = `https://wa.me/${CONTACT_INTL}`;

// Categories that get their own look on the home page.
export const VIDEO_CATEGORY = "video";
export const OPINION_CATEGORIES = ["review", "article"];
export const PRESS_CATEGORY = "press-conference";
export const YOUTH_CATEGORY = "youth";
/** «روایات نیمه شب»: the channel's 🎱 posts. A section of its own, kept out of the home page's news. */
export const MIDNIGHT_CATEGORY = { slug: "midnight-stories", name: "روایات نیمه شب" };
