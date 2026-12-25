"use client";

import Link, { useSitePath, useTr } from "@/lib/i18n/client";
import { useEffect, useRef, useState } from "react";
import { logoutFan } from "./predict/actions";

/** Header corner: «ورود» for visitors, the fan's photo and name once signed in. */
export function UserButton({ fan }: { fan: { name: string; avatar?: string } | null }) {
  const tr = useTr();
  const pathname = useSitePath();
  if (!fan) {
    const next = pathname.startsWith("/predict/login") ? "/predict/" : pathname;
    return (
      <Link href={`/predict/login/?next=${encodeURIComponent(next)}`} className="user-btn" aria-label={tr("ورود یا ثبت‌نام")}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <circle cx="12" cy="8.5" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
        <span className="user-btn-label">{tr("ورود")}</span>
      </Link>
    );
  }
  return <AccountMenu fan={fan} />;
}

/** Signed in: the photo and name open a small menu (profile, contest, sign out). */
function AccountMenu({ fan }: { fan: { name: string; avatar?: string } }) {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const pathname = useSitePath();
  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", esc);
    };
  }, [open]);
  const letter = fan.name.replace(/^هوادار\s*/, "");
  return (
    <div className="account" ref={box}>
      <button type="button" className="user-btn is-in" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)} title={tr("حساب کاربری: {0}", fan.name)}>
        {fan.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={fan.avatar} alt="" width={28} height={28} />
        ) : (
          <span className="user-btn-letter" aria-hidden="true">{/^\p{L}/u.test(letter) ? letter.charAt(0) : "👤"}</span>
        )}
        <span className="user-btn-label">{tr.fan(fan.name)}</span>
      </button>
      {open && (
        <div className="account-menu" role="menu">
          <p className="account-name">{tr.fan(fan.name)}</p>
          <Link href="/predict/me/" role="menuitem">{tr("👤 پروفایل من")}</Link>
          <Link href="/predict/" role="menuitem">{tr("🎯 مسابقهٔ پیش‌بینی")}</Link>
          <Link href="/ratings/" role="menuitem">{tr("⭐ نمره به بازیکنان")}</Link>
          <form action={logoutFan}>
            <button type="submit" role="menuitem" className="account-logout">{tr("↩️ خروج از حساب")}</button>
          </form>
        </div>
      )}
    </div>
  );
}
