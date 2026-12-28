"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { useTr } from "@/lib/i18n/client";
import { MAX_CHAT, type ChatLine } from "@/lib/voice-limits";
import { FanAvatar } from "../../predict/FanAvatar";
import { ToolIcon } from "../art";
import { voicePost, voteLine } from "../live";
import { Sheet } from "./Sheet";

type Props = {
  url: string; id: string; me?: string; lines: ChatLine[]; votes: Record<string, number>; box: Ref<HTMLElement>;
  /** The room's host or the site's admin: removes any line. */
  cleans: boolean;
  /** Opens a person's card (the host's tools, reporting). */
  onPerson: (id: string) => void;
  /** The last line is on the screen. */
  onSeen: (at: number) => void;
};

/** While a phone's keyboard is open, the bars at the bottom make room for it (html[data-typing]). */
function watchKeyboard(input: HTMLInputElement) {
  const view = window.visualViewport;
  const full = view?.height ?? 0;
  const root = document.documentElement;
  const look = () => {
    if (root.toggleAttribute("data-typing", !!view && view.height < full - 120)) requestAnimationFrame(() => input.scrollIntoView({ block: "nearest" }));
  };
  view?.addEventListener("resize", look);
  input.addEventListener("blur", () => {
    view?.removeEventListener("resize", look);
    root.removeAttribute("data-typing");
  }, { once: true });
}

/** The written chat beside the room: comments with likes, for those who listen. */
export function Chat({ url, id, me, lines, votes, box, cleans, onPerson, onSeen }: Props) {
  const tr = useTr();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** The line that is about to be removed, until the fan confirms. */
  const [going, setGoing] = useState<ChatLine>();
  const list = useRef<HTMLUListElement>(null);
  const stuck = useRef(true);
  const last = lines.at(-1);

  // New lines are followed, unless the fan has scrolled back to read older ones.
  useEffect(() => {
    const el = list.current;
    if (!el) return;
    if (stuck.current || last?.by === me) el.scrollTop = el.scrollHeight;
    // On a phone the bars at the bottom cover the end of the screen.
    const seen = new IntersectionObserver(([e]) => e.isIntersecting && onSeen(last?.at ?? 0), { threshold: 0.5, rootMargin: innerWidth < 1000 ? "0px 0px -190px" : "0px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [last?.id, last?.at, last?.by, me, onSeen]);
  useEffect(() => {
    if (!error) return;
    const t = setTimeout(() => setError(""), 5000);
    return () => clearTimeout(t);
  }, [error]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy || !text.trim()) return;
    setBusy(true);
    const res = await voicePost(url, { ev: "say", id, text });
    setBusy(false);
    setError(res.error ?? "");
    if (!res.error) setText("");
  };

  // Leaving the room with the keyboard open: the input is gone without a blur.
  useEffect(() => () => document.documentElement.removeAttribute("data-typing"), []);

  return (
    <section className="vchat" ref={box} aria-label={tr("گفتگوی نوشتاری")}>
      <h2 className="vhead"><ToolIcon name="chat" size={20} /> {tr("گفتگوی نوشتاری")}</h2>
      <ul ref={list} role="log" tabIndex={0} aria-label={tr("گفتگوی نوشتاری")} onScroll={(e) => (stuck.current = e.currentTarget.scrollHeight - e.currentTarget.scrollTop - e.currentTarget.clientHeight < 60)}>
        {!lines.length && <li className="vchat-none">{tr("هنوز کسی چیزی ننوشته است؛ شما شروع کنید.")}</li>}
        {lines.map((l) => (
          <li key={l.id} className={l.by === me ? "is-me" : undefined}>
            <div className="vchat-by">
              <button type="button" disabled={l.by === me} onClick={() => onPerson(l.by)}><FanAvatar name={l.name} src={l.avatar} size={28} /><b>{l.by === me ? tr("شما") : tr.fan(l.name)}</b></button>
              {(cleans || l.by === me) && <button type="button" className="vchat-del" title={tr("حذف پیام")} aria-label={tr("حذف پیام")} onClick={() => setGoing(l)}><ToolIcon name="bin" size={20} /></button>}
            </div>
            <p dir="auto">{l.text}</p>
            <div className="vchat-votes">
              {([[1, "موافقم", l.up], [-1, "مخالفم", l.down]] as const).map(([w, label, n]) => (
                <button key={w} type="button" className={w > 0 ? "is-up" : "is-down"} disabled={l.by === me} aria-pressed={votes[l.id] === w} aria-label={`${tr(label)}: ${tr.num(n)}`} title={tr(label)} onClick={async () => setError((await voteLine(l.id, w)) ?? "")}>
                  <ToolIcon name="like" size={17} /><span>{tr.num(n)}</span>
                </button>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="vnote" role="alert">{tr(error)}</p>}
      <form onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={MAX_CHAT} onFocus={(e) => watchKeyboard(e.currentTarget)} placeholder={tr("نظرتان را بنویسید…")} aria-label={tr("نظرتان را بنویسید…")} autoComplete="off" enterKeyHint="send" />
        {/* The keyboard stays open while a line is sent. */}
        <button aria-label={tr("فرستادن پیام")} title={tr("فرستادن پیام")} disabled={busy || !text.trim()} onPointerDown={(e) => e.preventDefault()}><ToolIcon name="send" size={22} /></button>
      </form>
      {going && (
        <Sheet label={tr("حذف پیام")} onClose={() => setGoing(undefined)}>
          <strong>{tr("این پیام پاک شود؟")}</strong>
          <p className="vchat-going" dir="auto">{going.text}</p>
          <p className="muted">{tr("پیام برای همه پاک می‌شود و برنمی‌گردد.")}</p>
          <div className="vsheet-row">
            <button type="button" className="btn vchat-yes" onClick={async () => {
              setGoing(undefined);
              setError((await voicePost(url, { ev: "unsay", id, line: going.id })).error ?? "");
            }}>{tr("بله، پاک شود")}</button>
            <button type="button" className="btn btn-line" autoFocus onClick={() => setGoing(undefined)}>{tr("انصراف")}</button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
