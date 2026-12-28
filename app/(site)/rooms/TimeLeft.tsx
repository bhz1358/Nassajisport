"use client";

import { useEffect, useState } from "react";
import { useTr } from "@/lib/i18n/client";
import { warnMark } from "@/lib/voice-limits";
import { ToolIcon } from "./art";
import { useVoice } from "./live";

/** Milliseconds until the room closes, counted down; undefined for a room without an end. */
function useLeft(): number | undefined {
  const { ends, status } = useVoice();
  const [now, setNow] = useState(() => Date.now());
  const on = ends > 0 && (status === "live" || status === "again");
  useEffect(() => {
    if (!on) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [on, ends]);
  return on ? Math.max(0, ends - now) : undefined;
}

function useClock() {
  const tr = useTr();
  const two = (n: number) => `${n < 10 ? tr.num(0) : ""}${tr.num(n)}`;
  return (ms: number) => {
    const s = Math.ceil(ms / 1000);
    const h = Math.floor(s / 3600);
    return `${h ? `${tr.num(h)}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
  };
}

/** The room's clock, beside the speakers. */
export function TimeLeft() {
  const tr = useTr();
  const left = useLeft();
  const clock = useClock();
  if (left === undefined) return null;
  return <span className={`vleft${left <= 15 * 60_000 ? " is-near" : ""}`} title={tr("زمان باقی‌ماندهٔ اتاق")} aria-label={tr("زمان باقی‌ماندهٔ اتاق")}><ToolIcon name="clock" size={15} /><bdi dir="ltr">{clock(left)}</bdi></span>;
}

/** Two soft notes, for those who listen with the phone in their pocket. */
function chime() {
  try {
    const a = new AudioContext();
    [660, 880].forEach((f, i) => {
      const o = a.createOscillator();
      const g = a.createGain();
      const t = a.currentTime + i * 0.22;
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.12, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
      o.connect(g).connect(a.destination);
      o.start(t);
      o.stop(t + 0.42);
    });
    setTimeout(() => void a.close(), 1200);
    navigator.vibrate?.([120, 80, 120]);
  } catch {}
}

/** 15, 10 and 5 minutes before the end, on every page: the room is about to close. */
export function TimeWarning() {
  const tr = useTr();
  const { ends, length } = useVoice();
  const left = useLeft();
  const clock = useClock();
  const mark = left === undefined ? 0 : warnMark(left, length);
  const [closed, setClosed] = useState("");
  // A room that got more time warns again.
  const key = mark ? `${Math.round(ends / 30_000)}:${mark}` : "";
  useEffect(() => {
    if (mark) chime();
  }, [mark]);
  if (!mark || left === undefined || closed === key) return null;
  return (
    <aside className="vwarn" role="alert">
      <span className="vwarn-pic"><ToolIcon name="clock" size={28} /></span>
      <div>
        <strong>{tr("زمان اتاق رو به پایان است")}</strong>
        <small>{tr("{0} تا بسته شدن اتاق مانده است.", clock(left))}</small>
      </div>
      <button type="button" onClick={() => setClosed(key)}>{mark > 5 ? tr("۵ دقیقهٔ بعد یادآوری کن") : tr("متوجه شدم")}</button>
    </aside>
  );
}
