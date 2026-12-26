"use client";

import Link, { useSitePath, useTr } from "@/lib/i18n/client";
import { useEffect, useRef } from "react";
import { LangLinks } from "./LangSwitch";

export type MoreItem = { label: string; href: string; icon: string; /** Shown only where the main menu lacks it. */ only?: "phone" | "wide"; download?: boolean };

const ID = "more-menu";
/** Opens «بیشتر»; its buttons are in the header menu and the bottom one. */
export const openMore = () => (document.getElementById(ID) as HTMLDialogElement | null)?.showModal();

/** Every page that is not in the main menu: a sheet from the bottom on phones, a panel under the header on wide screens. */
export function MoreMenu({ items }: { items: MoreItem[] }) {
  const tr = useTr();
  const box = useRef<HTMLDialogElement>(null);
  const path = useSitePath();
  useEffect(() => box.current?.close(), [path]);
  return (
    <dialog id={ID} ref={box} className="moredlg" aria-labelledby="more-title" onClick={(e) => (e.target === e.currentTarget || (e.target as Element).closest("a")) && box.current?.close()}>
      <div className="more-in">
        <div className="more-head">
          <h2 id="more-title">{tr("بیشتر")}</h2>
          <button type="button" onClick={() => box.current?.close()}>{tr("بستن")}</button>
        </div>
        <ul className="more-grid">
          {items.map((m) => {
            const inner = (
              <>
                <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d={m.icon} fill="currentColor" fillRule="evenodd" /></svg>
                {m.label}
              </>
            );
            return (
              <li key={m.href + m.label} className={m.only ? `is-${m.only}` : undefined}>
                {/^https?:/i.test(m.href) || m.download ? (
                  <a href={m.href} {...(m.download ? { download: "" } : { target: "_blank", rel: "noopener" })}>{inner}</a>
                ) : (
                  <Link href={m.href} aria-current={path === m.href ? "page" : undefined}>{inner}</Link>
                )}
              </li>
            );
          })}
        </ul>
        <LangLinks />
      </div>
    </dialog>
  );
}
