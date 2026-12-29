"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { can, sectionOfPath, type Role } from "@/lib/roles";

const GROUPS: { title: string; items: { href: string; label: string }[] }[] = [
  { title: "", items: [{ href: "/admin/", label: "داشبورد" }, { href: "/admin/account/", label: "حساب من" }] },
  {
    title: "محتوا",
    items: [
      { href: "/admin/posts/", label: "خبرها و برگه‌ها" },
      { href: "/admin/translations/", label: "ترجمه (انگلیسی و عربی)" },
      { href: "/admin/comments/", label: "نظرها" },
      { href: "/admin/categories/", label: "دسته‌ها" },
      { href: "/admin/media/", label: "رسانه" },
      { href: "/admin/telegram/", label: "تلگرام" },
    ],
  },
  {
    title: "فوتبال",
    items: [
      { href: "/admin/league/", label: "جدول و بازی‌ها" },
      { href: "/admin/squad/", label: "بازیکنان و کادر" },
      { href: "/admin/squad/lineup/", label: "ترکیب بازی" },
      { href: "/admin/match-reports/", label: "گزارش بازی‌ها" },
      { href: "/admin/stories/", label: "کارت استوری" },
      { href: "/admin/ratings/", label: "نمرهٔ هواداران" },
      { href: "/admin/predict/", label: "مسابقهٔ پیش‌بینی" },
      { href: "/admin/quiz/", label: "چالش نساجی‌شناسی" },
      { href: "/admin/penalty/", label: "بازی پنالتی" },
      { href: "/admin/crossword/", label: "جدول نساجی" },
      { href: "/admin/voice/", label: "کافه نساجی (اتاق صوتی)" },
      { href: "/admin/fans/", label: "هواداران (ثبت‌نامی‌ها)" },
      { href: "/admin/fan-reports/", label: "خبرنگار هوادار" },
      { href: "/admin/messages/", label: "پیام به تیم" },
    ],
  },
  {
    title: "سایت",
    items: [
      { href: "/admin/shop/", label: "فروشگاه" },
      { href: "/admin/menus/", label: "منوها" },
      { href: "/admin/ads/", label: "تبلیغات" },
      { href: "/admin/app/", label: "آمار اپلیکیشن" },
      { href: "/admin/notify/", label: "ارسال اعلان به اپ" },
      { href: "/admin/appearance/", label: "ظاهر و تم رنگی" },
      { href: "/admin/settings/", label: "تنظیمات" },
      { href: "/admin/backup/", label: "پشتیبان در بله" },
      { href: "/admin/users/", label: "کاربران" },
      { href: "/admin/import/", label: "درون‌ریزی وردپرس" },
    ],
  },
];

/** Panel menu; sections the user's role cannot open are left out. */
export function AdminNav({ role, pendingComments = 0, pendingReports = 0, pendingMessages = 0, pendingVoice = 0, shop }: { role: Role; pendingComments?: number; pendingReports?: number; pendingMessages?: number; pendingVoice?: number; /** Only for the shop's owner: orders waiting. */ shop?: number }) {
  const pathname = usePathname();
  const allowed = (href: string) => {
    if (href === "/admin/shop/") return shop !== undefined;
    const section = sectionOfPath(href);
    return !section || can(role, section);
  };
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i.href)) })).filter((g) => g.items.length);
  // The longest matching link wins, so /admin/squad/lineup/ doesn't also light up /admin/squad/.
  const nav = useRef<HTMLElement>(null);
  const all = groups.flatMap((g) => g.items.map((i) => i.href));
  const active = all
    .filter((h) => (h === "/admin/" ? pathname === "/admin/" || pathname === "/admin" : pathname.startsWith(h)))
    .sort((a, b) => b.length - a.length)[0];
  // On a phone the menu is one long row: the current section is brought into sight.
  useEffect(() => {
    const el = nav.current;
    const a = el?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!el || !a || el.scrollWidth <= el.clientWidth) return;
    const [r, box] = [a.getBoundingClientRect(), el.getBoundingClientRect()];
    el.scrollLeft += r.left + r.width / 2 - (box.left + box.width / 2);
  }, [active]);
  return (
    <nav ref={nav} className="a-nav" aria-label="منوی مدیریت">
      {groups.map((g) => (
        <div key={g.title} className="a-nav-group">
          {g.title && <span className="a-nav-title">{g.title}</span>}
          {g.items.map((i) => (
            <Link key={i.href} href={i.href} aria-current={i.href === active ? "page" : undefined}>
              {i.label}
              {i.href === "/admin/comments/" && pendingComments > 0 && <span className="a-badge">{pendingComments.toLocaleString("fa-IR")}</span>}
              {i.href === "/admin/messages/" && pendingMessages > 0 && <span className="a-badge">{pendingMessages.toLocaleString("fa-IR")}</span>}
              {i.href === "/admin/voice/" && pendingVoice > 0 && <span className="a-badge">{pendingVoice.toLocaleString("fa-IR")}</span>}
              {i.href === "/admin/shop/" && !!shop && <span className="a-badge">{shop.toLocaleString("fa-IR")}</span>}
              {i.href === "/admin/fan-reports/" && pendingReports > 0 && <span className="a-badge">{pendingReports.toLocaleString("fa-IR")}</span>}
            </Link>
          ))}
        </div>
      ))}
    </nav>
  );
}
