"use client";

import { createPortal } from "react-dom";

import Link, { useSitePath, useSiteRouter, useTr } from "@/lib/i18n/client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { openMore } from "./more-menu";

export function ReadingProgress() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const onScroll = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, window.scrollY / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  return <div className="reading-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />;
}

export function ShareBar({ title }: { title: string }) {
  const tr = useTr();
  const [copied, setCopied] = useState(false);
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(window.location.href), []);
  const text = encodeURIComponent(`${title}\n${url}`);
  return (
    <div className="share">
      <span>{tr("اشتراک‌گذاری")}</span>
      <a href={`https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`} target="_blank" rel="noopener">{tr("تلگرام")}</a>
      <a href={`https://wa.me/?text=${text}`} target="_blank" rel="noopener">{tr("واتس‌اپ")}</a>
      <button
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } catch {
            /* clipboard blocked; nothing to do */
          }
        }}
      >
        {copied ? tr("کپی شد") : tr("کپی لینک")}
      </button>
    </div>
  );
}

type NavItem = { label: string; href: string; icon?: string; children?: NavItem[]; /** Other addresses under this item. */ also?: string[] };

/** The fans' pages: all of them light «هواداران» in the menus. */
export const FAN_PATHS = ["/fans/", "/predict/", "/messages/", "/quiz/", "/penalty/", "/crossword/", "/rooms/", "/ratings/", "/fan-reporter/", "/category/fan-reporter/"];
const MORE_ICON = "M3 3h8v8H3zM13 3h8v8h-8zM3 13h8v8H3zM13 13h8v8h-8z";

const isExternal = (href: string) => /^https?:\/\//i.test(href);
const pathOf = (href: string) => href.split(/[?#]/)[0];

const NavIcon = ({ d }: { d?: string }) =>
  d ? (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d={d} fill="currentColor" fillRule="evenodd" />
    </svg>
  ) : null;

/** One menu link: other sites open in a new tab. */
function NavLink({ item, className, ...rest }: { item: NavItem; className?: string } & React.AnchorHTMLAttributes<HTMLAnchorElement>) {
  const inner = (
    <>
      <NavIcon d={item.icon} />
      {item.label}
    </>
  );
  return isExternal(item.href) ? (
    <a href={item.href} target="_blank" rel="noopener" className={className} {...rest}>
      {inner}
    </a>
  ) : (
    <Link href={item.href} className={className} {...rest}>
      {inner}
    </Link>
  );
}

/**
 * Main menu of wide screens, the twin of the bottom one: a picture over each word, and a lamp
 * that shines on the current page and glides to whatever item the pointer or keyboard is on. Items with a submenu open a
 * glass panel on hover (desktop) or with the arrow beside them (touch, keyboard).
 */
export function MainNav({ items }: { items: NavItem[] }) {
  const tr = useTr();
  const pathname = useSitePath();
  const nav = useRef<HTMLElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [glide, setGlide] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  // The longest matching address wins (so /category/news/ beats /); a parent is
  // current when one of its submenu items is. External links never match.
  const activeIndex = items.reduce(
    (best, item, i) => {
      const paths = [item.href, ...(item.also ?? []), ...(item.children ?? []).map((c) => c.href)].filter((h) => h && !isExternal(h)).map(pathOf);
      const hit = paths.filter((p) => (p === "/" ? pathname === "/" : pathname.startsWith(p))).sort((x, y) => y.length - x.length)[0];
      return hit !== undefined && (best.len < 0 || hit.length > best.len) ? { i, len: hit.length } : best;
    },
    { i: -1, len: -1 },
  ).i;

  const itemEl = (i: number) => nav.current?.querySelectorAll<HTMLElement>(":scope > .nav-item")[i];
  const moveTo = useCallback((el: HTMLElement | null | undefined) => {
    setGlide(el ? { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight } : null);
  }, []);
  const toActive = useCallback(() => {
    moveTo(activeIndex >= 0 ? nav.current?.querySelectorAll<HTMLElement>(":scope > .nav-item")[activeIndex] : null);
  }, [activeIndex, moveTo]);

  useEffect(() => {
    toActive();
    const el = nav.current;
    if (!el) return;
    // Fonts loading or the window resizing move the links.
    const ro = new ResizeObserver(toActive);
    ro.observe(el);
    el.querySelectorAll(":scope > .nav-item").forEach((i) => ro.observe(i));
    return () => ro.disconnect();
  }, [toActive]);

  // Close on navigation.
  useEffect(() => setOpen(null), [pathname]);

  // Place the panel under its item. The panel is rendered into <body> (a portal) with
  // position: fixed, so neither the menu's horizontal scrolling nor the glass header
  // (whose backdrop-filter would otherwise become the panel's frame) can move it.
  // Measured before paint, so a panel moving to another item never flashes in the old place.
  useLayoutEffect(() => {
    if (open === null) return;
    const place = () => {
      const trigger = itemEl(open);
      const el = panel.current;
      if (!trigger || !el) return;
      const r = trigger.getBoundingClientRect();
      const w = el.offsetWidth;
      // RTL: line the panel up with the item's right edge, kept on screen.
      const right = Math.min(window.innerWidth - 8, r.right);
      const left = tr.dir === "ltr" ? Math.min(r.left, window.innerWidth - 8 - w) : right - w;
      setPos({ left: Math.max(8, left), top: r.bottom + 6 });
    };
    place();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!panel.current?.contains(t) && !itemEl(open)?.contains(t)) setOpen(null);
    };
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true });
    nav.current?.addEventListener("scroll", place, { passive: true });
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    const navEl = nav.current;
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place);
      navEl?.removeEventListener("scroll", place);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open, tr]);

  const hoverOpen = (i: number) => {
    clearTimeout(closeTimer.current);
    setOpen(i);
  };
  const hoverClose = () => {
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setOpen(null), 180);
  };
  const isMouse = (e: React.PointerEvent) => e.pointerType === "mouse";
  const openItem = open !== null ? items[open] : undefined;

  return (
    <nav
      ref={nav}
      className="mnav"
      aria-label={tr("منوی اصلی")}
      onMouseLeave={toActive}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) toActive();
      }}
    >
      <span className="nav-glider" aria-hidden="true" style={glide ? { width: glide.w, height: glide.h, transform: `translate(${glide.x}px, ${glide.y}px)` } : { opacity: 0 }} />
      {items.map((item, i) => {
        const sub = item.children?.length ? item.children : undefined;
        const current = i === activeIndex ? ("page" as const) : undefined;
        return (
          <span
            key={i}
            className={`nav-item ${sub ? "has-sub" : ""} ${open === i ? "is-open" : ""}`}
            onMouseEnter={(e) => moveTo(e.currentTarget)}
            onPointerEnter={(e) => sub && isMouse(e) && hoverOpen(i)}
            onPointerLeave={(e) => sub && isMouse(e) && hoverClose()}
            onFocus={(e) => moveTo(e.currentTarget)}
          >
            {item.href ? (
              <NavLink item={item} aria-current={current} />
            ) : (
              // A parent without an address of its own just opens its submenu.
              <button type="button" className="nav-parent" aria-current={current} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <NavIcon d={item.icon} />
                {item.label}
              </button>
            )}
            {sub && (
              <button
                type="button"
                className="nav-caret"
                aria-label={tr("زیرمنوی {0}", item.label)}
                aria-expanded={open === i}
                aria-controls="nav-sub-panel"
                onClick={() => setOpen(open === i ? null : i)}
              >
                <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
            )}
          </span>
        );
      })}
      <span className="nav-item" onMouseEnter={(e) => moveTo(e.currentTarget)} onFocus={(e) => moveTo(e.currentTarget)}>
        <button type="button" className="nav-parent" aria-haspopup="dialog" onClick={openMore}>
          <NavIcon d={MORE_ICON} />
          {tr("بیشتر")}
        </button>
      </span>
      {openItem?.children?.length && typeof document !== "undefined" ? createPortal(
        <div
          ref={panel}
          id="nav-sub-panel"
          className="nav-sub"
          role="menu"
          aria-label={tr("زیرمنوی {0}", openItem.label)}
          style={pos ? { left: pos.left, top: pos.top } : { visibility: "hidden" }}
          onPointerEnter={(e) => isMouse(e) && clearTimeout(closeTimer.current)}
          onPointerLeave={(e) => isMouse(e) && hoverClose()}
        >
          {openItem.children.map((c, j) => (
            <NavLink
              key={j}
              item={c}
              role="menuitem"
              className={!isExternal(c.href) && (pathOf(c.href) === "/" ? pathname === "/" : pathname.startsWith(pathOf(c.href))) ? "is-current" : ""}
              onClick={() => setOpen(null)}
            />
          ))}
        </div>,
        document.body,
      ) : null}
    </nav>
  );
}

const TABS = [
  { label: "خانه", paths: ["/"], icon: "M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7h-6v7H4a1 1 0 0 1-1-1z" },
  { label: "اخبار", paths: ["/category/news/"], icon: "M4 4h13v14a1.5 1.5 0 0 0 3 0V8h2v10.5a2.5 2.5 0 0 1-2.5 2.5h-15A2.5 2.5 0 0 1 2 18.5V6a2 2 0 0 1 2-2zM5 7.5v4h4.5v-4zM11 7.5v1.5h3.5V7.5zM11 10.5V12h3.5v-1.5zM5 14v1.5h9.5V14zM5 17v1.5h9.5V17z" },
  { label: "مسابقات", paths: ["/league/", "/match-reports/"], icon: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 4l3 2.2-1.2 3.6h-3.6L9 8.2z" },
  { label: "هواداران", paths: FAN_PATHS, icon: "M12 21S2.5 15 2.5 8.7A5 5 0 0 1 12 6.4a5 5 0 0 1 9.5 2.3C21.5 15 12 21 12 21z" },
];

/** Thumb-reachable navigation on phones. */
export function TabBar() {
  const tr = useTr();
  const pathname = useSitePath();
  const at = TABS.findIndex((t) => t.paths.some((p) => (p === "/" ? pathname === "/" : pathname.startsWith(p))));
  return (
    <nav className="tabbar" aria-label={tr("دسترسی سریع")} style={{ ["--tabs" as string]: TABS.length + 1, ["--at" as string]: Math.max(0, at) }}>
      {/* The spotlight: one lamp that glides to the current tab. */}
      <span className={`tab-light ${at < 0 ? "is-off" : ""}`} aria-hidden="true">
        <span />
      </span>
      {TABS.map((t, i) => (
        <Link key={t.label} href={t.paths[0]} aria-current={i === at ? "page" : undefined}>
          <NavIcon d={t.icon} />
          {tr(t.label)}
        </Link>
      ))}
      <button type="button" aria-haspopup="dialog" onClick={openMore}>
        <NavIcon d={MORE_ICON} />
        {tr("بیشتر")}
      </button>
    </nav>
  );
}

/**
 * The top stories, one at a time: swiped by hand, by the arrows or the dots, and moving on by
 * itself every 6 seconds until the visitor takes over.
 */
export function TopSlider({ children }: { children: React.ReactNode[] }) {
  const tr = useTr();
  const track = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const [taken, setTaken] = useState(false);
  const count = children.length;

  const go = useCallback((i: number) => {
    const el = track.current;
    const slide = el?.children[i] as HTMLElement | undefined;
    // offsetLeft is negative for the next slides of a right-to-left page, as scrollLeft is.
    if (slide) el!.scrollTo({ left: slide.offsetLeft, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, []);

  useEffect(() => {
    if (hold || taken || count < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => !document.hidden && go((at + 1) % count), 6000);
    return () => clearInterval(t);
  }, [at, hold, taken, count, go]);

  const pick = (i: number) => {
    setTaken(true);
    go((i + count) % count);
  };
  return (
    <section
      className="tslider"
      aria-roledescription="carousel"
      aria-label={tr("خبرهای مهم")}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHold(true)}
      onPointerLeave={() => setHold(false)}
      onFocus={() => setHold(true)}
      onBlur={() => setHold(false)}
    >
      <div
        ref={track}
        className="tslider-track"
        onTouchStart={() => setTaken(true)}
        onScroll={(e) => setAt(Math.round(Math.abs(e.currentTarget.scrollLeft) / e.currentTarget.clientWidth))}
      >
        {children.map((c, i) => (
          <div key={i} inert={i !== at}>{c}</div>
        ))}
      </div>
      {count > 1 && (
        <>
          <button type="button" className="tslider-arrow is-prev" aria-label={tr("خبر قبلی")} onClick={() => pick(at - 1)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <button type="button" className="tslider-arrow is-next" aria-label={tr("خبر بعدی")} onClick={() => pick(at + 1)}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
          <div className="tslider-dots">
            {children.map((_, i) => (
              <button key={i} type="button" aria-label={tr("خبر {0} از {1}", tr.num(i + 1), tr.num(count))} aria-current={i === at ? "true" : undefined} onClick={() => pick(i)} />
            ))}
          </div>
        </>
      )}
    </section>
  );
}

/**
 * While a match of the league is being played, reloads the page's data every minute
 * (scores, minute, table) without a full page reload. Paused while the tab is hidden.
 */
export function LiveRefresher({ every = 60 }: { every?: number }) {
  const router = useSiteRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, every * 1000);
    return () => clearInterval(t);
  }, [router, every]);
  return null;
}

/**
 * Week dropdown for the league schedule. Picking a week opens it right away; without
 * JavaScript the form's «نمایش» button does the same.
 */
export function WeekSelect({ basePath, anchor = "schedule", value, options }: { basePath: string; anchor?: string; value: number; options: { week: number; label: string }[] }) {
  const tr = useTr();
  const router = useSiteRouter();
  const [js, setJs] = useState(false);
  useEffect(() => setJs(true), []);
  return (
    <form action={tr.href(basePath)} method="get" className="week-select">
      <label className="sr-only" htmlFor={`week-select-${anchor}`}>{tr("انتخاب هفته")}</label>
      <select
        id={`week-select-${anchor}`}
        name="week"
        defaultValue={value}
        key={value}
        onChange={(e) => router.push(`${basePath}?week=${e.target.value}#${anchor}`, { scroll: false })}
      >
        {options.map((o) => (
          <option key={o.week} value={o.week}>
            {o.label}
          </option>
        ))}
      </select>
      {!js && <button type="submit">{tr("نمایش")}</button>}
    </form>
  );
}

/**
 * Phones and tablets: the header slides away while reading down the page and comes back as
 * soon as the reader scrolls up, so the screen is left to the content.
 */
export function HeaderAutoHide() {
  useEffect(() => {
    const header = document.querySelector<HTMLElement>(".site-header");
    if (!header) return;
    const small = window.matchMedia("(max-width: 1024px)");
    let last = window.scrollY;
    let ticking = false;
    const update = () => {
      ticking = false;
      const y = window.scrollY;
      const dy = y - last;
      if (!small.matches || y < 120 || document.querySelector(".nav-sub")) header.classList.remove("is-hidden");
      else if (dy > 8) header.classList.add("is-hidden");
      else if (dy < -8) header.classList.remove("is-hidden");
      if (Math.abs(dy) > 8 || y < 120) last = y;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        requestAnimationFrame(update);
      }
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    // Keyboard focus inside the header (Tab) brings it back.
    const onFocus = () => header.classList.remove("is-hidden");
    header.addEventListener("focusin", onFocus);
    return () => {
      window.removeEventListener("scroll", onScroll);
      header.removeEventListener("focusin", onFocus);
    };
  }, []);
  return null;
}
