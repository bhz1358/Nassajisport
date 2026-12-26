"use client";

import { useSiteRouter, useTr } from "@/lib/i18n/client";
import { startTransition, useActionState, useEffect, useRef, useState, useTransition } from "react";
import { MAX_CITY, MAX_MESSAGE, messageLength } from "@/lib/fan-wall-rules";
import { likeMessage, sendMessage, type SendState } from "./actions";

const Heart = () => (
  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
    <path d="M12 20.3 4.3 12.8a4.9 4.9 0 0 1 0-7 4.9 4.9 0 0 1 7 0l.7.8.7-.8a4.9 4.9 0 0 1 7 0 4.9 4.9 0 0 1 0 7Z" />
  </svg>
);

/** The heart with its counter; answers at once and is set right by the server. */
export function LikeButton({ id, likes, liked }: { id: string; likes: number; liked: boolean }) {
  const tr = useTr();
  const [state, setState] = useState({ likes, liked });
  const [pop, setPop] = useState(false);
  const [busy, start] = useTransition();
  const click = () => {
    if (busy) return;
    const before = state;
    setState({ liked: !before.liked, likes: before.likes + (before.liked ? -1 : 1) });
    setPop(!before.liked);
    start(async () => {
      try {
        setState((await likeMessage(id)) ?? before);
      } catch {
        setState(before);
      }
    });
  };
  return (
    <button type="button" className={`fw-like${pop ? " is-pop" : ""}`} aria-pressed={state.liked} aria-label={tr("پسندیدن این پیام ({0})", tr.num(state.likes))} onClick={click} onAnimationEnd={() => setPop(false)}>
      <Heart />
      <span key={state.likes}>{tr.num(state.likes)}</span>
    </button>
  );
}

type Props = { name: string; city?: string; to: string; groups: { label: string; options: { value: string; label: string }[] }[] };

/** The message is written on the label itself; a ring shows how many characters are left. */
export function Composer({ name, city, to, groups }: Props) {
  const tr = useTr();
  const [text, setText] = useState("");
  const [toWhom, setToWhom] = useState(to);
  const [town, setTown] = useState(city ?? "");
  const router = useSiteRouter();
  const [state, action, pending] = useActionState<SendState, FormData>(sendMessage, {});
  const n = messageLength(text);
  const left = MAX_MESSAGE - n;
  const done = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.sent) done.current?.focus();
    if (state.sent === "published") router.refresh();
  }, [state.sent, router]);

  if (state.sent)
    return (
      <div className="fw-composer fw-sent" ref={done} tabIndex={-1} role="status">
        <span aria-hidden="true">❤️</span>
        <strong>{state.sent === "published" ? tr("پیامتان روی دیوار رفت!") : tr("پیامتان رسید!")}</strong>
        <p>{state.sent === "published" ? tr("صفحه را پایین بیایید تا آن را ببینید.") : tr("بعد از بررسی تحریریه روی دیوار می‌رود.")}</p>
      </div>
    );
  return (
    // Not action={…}: React would then reset the form, and the chosen recipient, when a message is refused.
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
      className="fw-composer"
    >
      <label className="fw-to">
        <span>{tr("پیام برای")}</span>
        <select name="to" value={toWhom} onChange={(e) => setToWhom(e.target.value)}>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <textarea name="text" rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("حرف دلتان را به تیم بنویسید…")} aria-label={tr("متن پیام")} aria-describedby="fw-left" required />
      <div className="fw-composer-foot">
        <span className="fw-sign">
          <b>{name}</b>
          <input name="city" value={town} onChange={(e) => setTown(e.target.value)} maxLength={MAX_CITY} placeholder={tr("شهر (اختیاری)")} aria-label={tr("شهر (اختیاری)")} />
        </span>
        <span id="fw-left" className={`fw-ring${left < 0 ? " is-over" : left <= 20 ? " is-near" : ""}`} style={{ "--p": Math.min(1, n / MAX_MESSAGE) } as React.CSSProperties}>
          <span className="sr-only">{tr("حرف مانده:")}</span> <b dir="ltr">{left < 0 ? `-${tr.num(-left)}` : tr.num(left)}</b>
        </span>
        <button className="btn btn-primary" disabled={pending || n < 3 || left < 0}>{pending ? tr("در حال ارسال…") : tr("فرستادن پیام")}</button>
      </div>
      {state.error && <p className="fw-error" role="alert">{state.error}</p>}
    </form>
  );
}

/** One message at a time on the home page: moves on by itself, waits while it is touched or read. */
export function Rotator({ children }: { children: React.ReactNode[] }) {
  const tr = useTr();
  const [at, setAt] = useState(0);
  const [hold, setHold] = useState(false);
  const count = children.length;
  useEffect(() => {
    if (hold || count < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => !document.hidden && setAt((i) => (i + 1) % count), 6000);
    return () => clearInterval(t);
  }, [hold, count]);
  return (
    <div className="fw-rotator" onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="fw-stage">
        {children.map((c, i) => (
          <div key={i} className={i === at ? "is-on" : ""} inert={i !== at}>{c}</div>
        ))}
      </div>
      {count > 1 && (
        <div className="fw-dots">
          {children.map((_, i) => (
            <button key={i} type="button" aria-label={tr("پیام {0}", tr.num(i + 1))} aria-current={i === at ? "true" : undefined} onClick={() => setAt(i)} />
          ))}
        </div>
      )}
    </div>
  );
}
