"use client";

import { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useCallback, useEffect, useRef, useState } from "react";

type Via = "bale" | "telegram";
type Step =
  | { kind: "idle" }
  | { kind: "wait"; via: Via; code: string; link?: string; app?: string; bot?: string; inBot: boolean; error?: string }
  | { kind: "expired"; via: Via }
  | { kind: "error"; message: string };

const MESSENGERS: Record<Via, { url: string; app: string; bot: string; start: string; botWord: string; host: RegExp }> = {
  bale: { url: "/predict/login/status/", app: "بله", bot: "بازوی نساجی اسپرت", start: "ورود با بله", botWord: "بازو", host: /ble\.ir\/([^?]+)/ },
  telegram: { url: "/predict/login/telegram/", app: "تلگرام", bot: "ربات نساجی اسپرت", start: "ورود با تلگرام", botWord: "ربات", host: /\/([^/?]+)\?start=/ },
};

/** Sign-in through the site's bot in Bale and/or Telegram: a code, the bot, the fan's own number. */
export function BaleLogin({ next, via = ["bale"] }: { next: string; via?: Via[] }) {
  const tr = useTr();
  const router = useSiteRouter();
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [busy, setBusy] = useState<Via | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const waitingVia = step.kind === "wait" ? step.via : null;

  const check = useCallback(async () => {
    if (!waitingVia) return;
    try {
      const r = await fetch(tr.href(MESSENGERS[waitingVia].url), { cache: "no-store" }).then((x) => x.json());
      if (r.status === "done") {
        router.replace(r.named ? next : `/predict/me/?welcome=1&next=${encodeURIComponent(next)}`);
        router.refresh();
        return;
      }
      if (r.status === "expired") return setStep({ kind: "expired", via: waitingVia });
      if (r.status === "blocked") return setStep({ kind: "error", message: tr("حساب شما در مسابقه غیرفعال شده است.") });
      setStep((s) => (s.kind === "wait" ? { ...s, inBot: r.status === "bale", error: r.error } : s));
    } catch {
      /* offline for a moment: try again */
    }
    timer.current = setTimeout(check, 2000);
  }, [next, router, waitingVia, tr]);

  // Poll while waiting; come back at once when the fan returns to this tab.
  useEffect(() => {
    if (!waitingVia) return;
    timer.current = setTimeout(check, 2000);
    const again = () => {
      if (document.visibilityState === "visible" && timer.current) {
        clearTimeout(timer.current);
        check();
      }
    };
    document.addEventListener("visibilitychange", again);
    return () => {
      document.removeEventListener("visibilitychange", again);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [check, waitingVia]);

  async function start(which: Via) {
    setBusy(which);
    try {
      const res = await fetch(tr.href(MESSENGERS[which].url), { method: "POST" });
      const r = await res.json();
      if (!res.ok) return setStep({ kind: "error", message: r.error ?? tr("ورود فعلاً ممکن نیست.") });
      setStep({ kind: "wait", via: which, code: r.code, link: r.link, app: r.app, bot: r.bot, inBot: false });
      // Bale opens in a new tab; Telegram through its app link (the fan taps the button).
      if (which === "bale" && r.link) window.open(r.link, "_blank", "noopener");
    } catch {
      setStep({ kind: "error", message: tr("اتصال به سایت برقرار نشد؛ دوباره امتحان کنید.") });
    } finally {
      setBusy(null);
    }
  }

  if (step.kind === "wait") {
    const own = MESSENGERS[step.via];
    const m = { ...own, app: tr(own.app), bot: tr(own.bot), botWord: tr(own.botWord) };
    const bot = step.bot ?? step.link?.match(m.host)?.[1];
    const open = step.app ?? step.link;
    return (
      <div className={`bale-login via-${step.via}`}>
        <ol className="bale-steps">
          <li className={step.inBot ? "done" : "now"}>
            {bot ? (
              <>{tr.rich("دکمهٔ زیر را بزنید تا {0} باز شود؛ آن‌جا دکمهٔ «شروع» (START) پایین صفحه را بزنید.", m.app)}</>
            ) : (
              <>{tr.rich("{0} را باز کنید و در {1} دکمهٔ «شروع» (START) پایین صفحه را بزنید.", m.app, m.bot)}</>
            )}
            {open && (
              <a href={open} target={step.app ? undefined : "_blank"} rel="noopener" className={`btn btn-primary bale-open via-${step.via}`}>
                {bot ? tr("باز کردن @{0} در {1}", bot, m.app) : tr("باز کردن {0}", m.app)}
              </a>
            )}
            {step.app && step.link && (
              <small className="bale-alt">{tr.rich("باز نشد؟ در {0} نام {1} را جستجو کنید، یا {2}", m.app, <b dir="ltr">{bot}</b>, <a href={step.link} target="_blank" rel="noopener" dir="ltr">
                  {step.link.replace(/^https?:\/\//, "").replace(/\?.*$/, "")}
                </a>)}</small>
            )}
          </li>
          <li className={step.inBot ? "now" : ""}>{tr("دکمهٔ «📱 ارسال شمارهٔ من» را بزنید و «OK» را تأیید کنید.")}</li>
          <li>{tr("دکمهٔ «↩️ بازگشت به سایت» را بزنید؛ وارد شده‌اید.")}</li>
        </ol>
        <div className="bale-code">
          <span>{tr.rich("اگر پیام {0} نیامد، این کد را در {1} بفرستید:", m.botWord, bot ? <b dir="ltr">@{bot}</b> : m.botWord)}</span>
          <strong dir="ltr">{tr.digits(step.code)}</strong>
        </div>
        <p className="bale-wait" aria-live="polite">
          <span className="live-dot" /> {step.inBot ? tr("منتظر شمارهٔ شما در {0}…", m.app) : tr("منتظر شروع در {0}…", m.app)}
        </p>
        {step.error && <p className="form-error">{step.error}</p>}
        {via.length > 1 && (
          <button type="button" className="btn-link bale-switch" onClick={() => setStep({ kind: "idle" })}>{tr("انتخاب پیام‌رسان دیگر")}</button>
        )}
      </div>
    );
  }

  return (
    <div className="bale-login">
      {step.kind === "expired" && <p className="form-error">{tr.rich("مهلت ورود (۱۰ دقیقه) تمام شد؛ دوباره «{0}» را بزنید.", tr(MESSENGERS[step.via].start))}</p>}
      {step.kind === "error" && <p className="form-error">{step.message}</p>}
      <div className="bale-choices">
        {via.map((v) => (
          <button key={v} type="button" className={`btn btn-primary bale-start via-${v}`} onClick={() => start(v)} disabled={!!busy}>
            {busy === v ? tr("لطفاً صبر کنید…") : tr(MESSENGERS[v].start)}
          </button>
        ))}
      </div>
      <p className="muted">{tr.rich("ثبت‌نام و ورود یکی است و رمز عبور لازم ندارد.{0} شمارهٔ شما فقط برای جلوگیری از حساب تکراری و تماس با برندگان است و در سایت نمایش داده نمی‌شود.", via.length > 1 ? tr(" با هر دو پیام‌رسان و یک شماره، حساب شما یکی است.") : "")}</p>
    </div>
  );
}
