"use client";

import { useEffect, useRef, useState } from "react";
import { LANG_INFO, LANGS, localPath, type Lang } from "@/lib/i18n/config";
import { useSitePath, useTr } from "@/lib/i18n/client";

/** Plain links on purpose: another language needs the whole page again (its lang and direction). */
function LangLink({ lang, className }: { lang: Lang; className?: string }) {
  const tr = useTr();
  const path = useSitePath();
  return (
    <a
      href={localPath(lang, path)}
      hrefLang={LANG_INFO[lang].locale}
      lang={lang}
      dir={LANG_INFO[lang].dir}
      className={className}
      aria-current={lang === tr.lang ? "true" : undefined}
      // Keep the week, search words and so on of the page being read.
      onClick={(e) => {
        const q = new URLSearchParams(location.search);
        for (const k of ["ok", "error", "comment", "comment_error", "done"]) q.delete(k);
        if (q.size) e.currentTarget.href = `${localPath(lang, path)}?${q}`;
      }}
    >
      {LANG_INFO[lang].name}
    </a>
  );
}

/** Header button: the current language's short name, opening the list of languages. */
export function LangSwitch() {
  const tr = useTr();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
    };
  }, [open]);

  return (
    <div className="lang-switch" ref={box}>
      <button type="button" className="icon-btn lang-btn" aria-label={tr("انتخاب زبان")} aria-expanded={open} onClick={() => setOpen(!open)}>
        {LANG_INFO[tr.lang].short}
      </button>
      {open && (
        <div className="lang-menu">
          {LANGS.map((l) => (
            <LangLink key={l} lang={l} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Footer: every language as a link (also what search engines follow). */
export function LangLinks() {
  const tr = useTr();
  return (
    <nav className="lang-links" aria-label={tr("زبان")}>
      {LANGS.map((l) => (
        <LangLink key={l} lang={l} />
      ))}
    </nav>
  );
}
