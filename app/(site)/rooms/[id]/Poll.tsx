"use client";

import { useEffect, useState, type RefObject } from "react";
import { useTr } from "@/lib/i18n/client";
import { MAX_POLL_OPTION, MAX_POLL_OPTIONS, MAX_POLL_Q, type RoomPoll } from "@/lib/voice-limits";
import { ToolIcon } from "../art";
import { choose } from "../live";
import { Sheet } from "./Sheet";

type Act = (body: object) => Promise<boolean>;

/** The host's question, with a bar for each answer that grows as the fans vote. */
export function Poll({ poll, mine, runs, box, act, onError, onAgain, onSight }: {
  poll: RoomPoll; mine: number; /** The host or the site's admin. */ runs: boolean; box: RefObject<HTMLElement | null>;
  act: Act; onError: (text: string) => void; onAgain: () => void; onSight: (on: boolean) => void;
}) {
  const tr = useTr();
  const total = poll.counts.reduce((a, b) => a + b, 0);
  const top = Math.max(...poll.counts);
  useEffect(() => {
    if (!box.current) return;
    const seen = new IntersectionObserver(([e]) => onSight(e.isIntersecting), { threshold: 0.4, rootMargin: innerWidth < 1000 ? "0px 0px -190px" : "0px" });
    seen.observe(box.current);
    return () => (seen.disconnect(), onSight(false));
  }, [box, onSight]);
  return (
    <section className={`vpoll${poll.closed ? " is-closed" : ""}`} ref={box} aria-label={tr("نظرسنجی")}>
      <h2 className="vhead"><ToolIcon name="poll" size={20} /> {tr("نظرسنجی")}<span className="vlive-tag">{poll.closed ? tr("تمام شد") : tr("زنده")}</span></h2>
      <p className="vpoll-q">{poll.q}</p>
      <ul>
        {poll.options.map((o, i) => {
          const part = total ? Math.round((100 * poll.counts[i]) / total) : 0;
          return (
            <li key={i}>
              <button type="button" className={poll.closed && top > 0 && poll.counts[i] === top ? "is-top" : ""} aria-pressed={mine === i} disabled={poll.closed} onClick={async () => onError((await choose(i)) ?? "")}>
                <i style={{ width: `${part}%` }} aria-hidden="true" />
                <span className="vpoll-dot" aria-hidden="true" />
                <span className="vpoll-o">{o}</span>
                <b>{tr("{0}٪", tr.num(part))}<small>{tr("{0} رأی", tr.num(poll.counts[i]))}</small></b>
              </button>
            </li>
          );
        })}
      </ul>
      <p className="vpoll-sum" role="status">{tr("{0} نفر رأی داده‌اند", tr.num(total))}{!poll.closed && ` · ${mine < 0 ? tr("یک گزینه را انتخاب کنید") : tr("می‌توانید رأی خود را عوض کنید")}`}</p>
      {runs && (
        <div className="vsheet-row">
          {poll.closed
            ? <><button type="button" className="btn btn-gold" onClick={onAgain}>{tr("نظرسنجی تازه")}</button><button type="button" className="btn btn-line" onClick={() => act({ ev: "pollend", poll: poll.id, on: true })}>{tr("برداشتن از اتاق")}</button></>
            : <button type="button" className="btn btn-gold" onClick={() => act({ ev: "pollend", poll: poll.id })}>{tr("پایان رأی‌گیری")}</button>}
        </div>
      )}
    </section>
  );
}

/** Where the host writes the question and its answers. */
export function PollSheet({ msg, act, onClose }: { msg: string; act: Act; onClose: () => void }) {
  const tr = useTr();
  const [options, setOptions] = useState(["", ""]);
  const [busy, setBusy] = useState(false);
  return (
    <Sheet label={tr("نظرسنجی تازه")} onClose={onClose}>
      <form
        className="vpoll-form"
        onSubmit={async (e) => {
          e.preventDefault();
          const q = String(new FormData(e.currentTarget).get("q") ?? "");
          setBusy(true);
          const done = await act({ ev: "poll", q, options });
          setBusy(false);
          if (done) onClose();
        }}
      >
        <label>
          <strong>{tr("سؤال شما")}</strong>
          <input name="q" required minLength={3} maxLength={MAX_POLL_Q} autoFocus autoComplete="off" placeholder={tr("مثلاً: بهترین بازیکن امشب کی بود؟")} />
        </label>
        <fieldset>
          <legend>{tr("گزینه‌ها")}</legend>
          {options.map((o, i) => (
            <div key={i}>
              <input value={o} required={i < 2} maxLength={MAX_POLL_OPTION} autoComplete="off" aria-label={tr("گزینهٔ {0}", tr.num(i + 1))} placeholder={tr("گزینهٔ {0}", tr.num(i + 1))} onChange={(e) => setOptions(options.map((x, j) => (j === i ? e.target.value : x)))} />
              {options.length > 2 && <button type="button" aria-label={tr("برداشتن گزینهٔ {0}", tr.num(i + 1))} onClick={() => setOptions(options.filter((_, j) => j !== i))}><ToolIcon name="close" size={18} /></button>}
            </div>
          ))}
          {options.length < MAX_POLL_OPTIONS && <button type="button" className="btn btn-line" onClick={() => setOptions([...options, ""])}>{tr("+ گزینهٔ دیگر")}</button>}
        </fieldset>
        {msg && <p className="vnote" role="alert">{tr(msg)}</p>}
        <div className="vsheet-row">
          <button className="btn btn-gold" disabled={busy}>{tr("شروع نظرسنجی")}</button>
          <button type="button" className="btn btn-line" onClick={onClose}>{tr("انصراف")}</button>
        </div>
      </form>
    </Sheet>
  );
}
