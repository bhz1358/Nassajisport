"use client";

import Link, { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useState } from "react";
import { GOAL_POINTS, type PenaltyResult } from "@/lib/penalty-rules";
import { Countdown } from "../quiz/countdown";

type Shot = { zone: number; keeper: number; result: PenaltyResult };

const PLACES = ["بالا، چپ", "بالا، وسط", "بالا، راست", "پایین، چپ", "پایین، وسط", "پایین، راست"];
const FLIGHT = 900;

/** Where the ball ends, as a move from the spot (the drawing is 400 wide). */
function ballMove({ zone, keeper, result }: Shot) {
  const side = (zone % 3) - 1;
  const high = zone < 3;
  if (result === "over") return `translate(${side * 122}px, -262px) scale(0.42)`;
  // A save ends in the keeper's hands.
  if (result === "save") return `translate(${(keeper - 1) * 104}px, ${high ? -196 : -140}px) scale(0.5)`;
  return `translate(${side * 122}px, ${high ? -206 : -128}px) scale(0.5)`;
}

function keeperMove({ zone, keeper, result }: Shot) {
  const side = keeper - 1;
  if (!side) return result === "save" && zone < 3 ? "translate(0, -18px)" : "translate(0, 4px)";
  const up = result === "save" && zone < 3;
  return `translate(${side * 52}px, ${up ? -22 : 18}px) rotate(${side * (up ? 42 : 68)}deg)`;
}

/** The goal, the keeper and the fan's shots of the day. `last`: the latest one, shown when none is left. */
export function PenaltyGame({ today: before, total, last, login }: { today: PenaltyResult[]; /** Shots the fan has today. */ total: number; last?: Shot; login?: { href: string; label: string; text: string } }) {
  const tr = useTr();
  const router = useSiteRouter();
  // The page's values at opening; the refresh after a shot is for the table under the game.
  const [still] = useState(() => before.length >= total);
  const [today, setToday] = useState(before);
  const [shot, setShot] = useState<Shot | undefined>(still ? last : undefined);
  const [done, setDone] = useState(still);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const left = Math.max(0, total - today.length);

  const take = async (zone: number) => {
    if (busy || shot) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(tr.href("/go/penalty/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ zone }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || tr("ثبت نشد؛ دوباره امتحان کنید."));
      setShot({ zone: j.zone, keeper: j.keeper, result: j.result });
      setTimeout(() => {
        setToday(j.today);
        setDone(true);
        router.refresh();
      }, FLIGHT + 150);
    } catch (e) {
      // A lost connection throws the browser's own (English) words.
      setError(e instanceof TypeError ? tr("ثبت نشد؛ دوباره امتحان کنید.") : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const next = () => {
    setShot(undefined);
    setDone(false);
  };

  return (
    <div className="pen">
      <div className={`pen-field${still ? " is-still" : ""}${done && shot ? ` is-${shot.result}` : ""}`} dir="ltr">
        <svg viewBox="0 0 400 340" aria-hidden="true">
          <defs>
            <pattern id="pen-net" width="12" height="12" patternUnits="userSpaceOnUse">
              <path d="M0 0h12M0 0v12" stroke="#fff" strokeOpacity="0.32" strokeWidth="1" fill="none" />
            </pattern>
            <linearGradient id="pen-grass" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#1f7a3c" />
              <stop offset="1" stopColor="#0f5226" />
            </linearGradient>
          </defs>
          <rect width="400" height="200" fill="#14202e" />
          <g fill="#fff" opacity="0.1">
            {Array.from({ length: 60 }, (_, i) => (
              <circle key={i} cx={((i * 53) % 400) + 4} cy={8 + (i % 5) * 9} r="4" />
            ))}
          </g>
          <rect y="188" width="400" height="152" fill="url(#pen-grass)" />
          <path d="M20 340L62 204h276l42 136" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2.5" />
          <rect x="30" y="62" width="340" height="130" fill="url(#pen-net)" />
          <g className="pen-keeper" style={shot && { transform: keeperMove(shot) }}>
            <path d="M178 124L158 96M222 124L242 96" stroke="#e8b93a" strokeWidth="13" strokeLinecap="round" />
            <circle cx="156" cy="92" r="8" fill="#fff" />
            <circle cx="244" cy="92" r="8" fill="#fff" />
            <path d="M190 158l-6 32M210 158l6 32" stroke="#1c1c1c" strokeWidth="13" strokeLinecap="round" />
            <rect x="176" y="114" width="48" height="48" rx="12" fill="#e8b93a" />
            <circle cx="200" cy="100" r="13" fill="#d9a877" />
            <path d="M187 98a13 13 0 0 1 26 0c-8-5-18-5-26 0z" fill="#2a1a12" />
          </g>
          <path d="M30 194V62h340v132" fill="none" stroke="#fff" strokeWidth="7" strokeLinejoin="round" strokeLinecap="round" />
          <ellipse cx="200" cy="318" rx="20" ry="5" fill="#000" opacity="0.3" />
          <g className="pen-ball" style={shot && { transform: ballMove(shot) }}>
            <circle cx="200" cy="298" r="20" fill="#fff" />
            <path d="M200 288l9.5 7-3.6 11h-11.8l-3.6-11zM200 278v10M181 292l9.5 3M187.5 314l6.6-8M212.5 314l-6.6-8M219 292l-9.5 3" fill="#222" stroke="#222" strokeWidth="2" strokeLinejoin="round" />
          </g>
        </svg>
        {!shot && !login && (
          <div className="pen-zones" role="group" aria-label={tr("کجای دروازه می‌زنید؟")}>
            {PLACES.map((p, zone) => (
              <button key={zone} type="button" disabled={busy} aria-label={tr(p)} onClick={() => take(zone)}>
                <span aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
        {done && shot && <strong className="pen-word" dir="auto">{shot.result === "goal" ? tr("گل!") : shot.result === "save" ? tr("مهار شد") : tr("بیرون رفت")}</strong>}
      </div>

      <div className="pen-say" aria-live="polite">
        {error && <p className="fan-reporter-error">{error}</p>}
        {login ? (
          <>
            <p>{login.text}</p>
            <Link className="btn btn-primary" href={login.href}>{login.label}</Link>
          </>
        ) : !shot ? (
          <p>{left === 1 ? tr("ضربهٔ آخر امروز؛ یک جای دروازه را بزنید.") : tr("یک جای دروازه را بزنید؛ امروز {0} ضربه دارید.", tr.num(left))}</p>
        ) : done ? (
          <>
            <p>
              {shot.result === "goal" ? tr("⚽ آفرین! {0} امتیاز گرفتید.", tr.num(GOAL_POINTS)) : shot.result === "save" ? tr("🧤 دروازه‌بان سمت شما را درست حدس زد.") : tr("توپ از بالای دروازه رفت.")}
            </p>
            {left > 0 ? (
              <button type="button" className="btn btn-primary" onClick={next}>{tr("ضربهٔ بعدی")}</button>
            ) : (
              <p className="muted">{tr.rich("ضربه‌های امروز تمام شد؛ ضربه‌های تازه تا {0} دیگر", <Countdown />)}</p>
            )}
          </>
        ) : (
          <p>{tr("توپ در راه است…")}</p>
        )}
      </div>

      {!login && (
        <ol className="pen-today" aria-label={tr("ضربه‌های امروز شما")}>
          {Array.from({ length: total }, (_, i) => {
            const r = today[i];
            return (
              <li key={i} className={r ? (r === "goal" ? "is-goal" : "is-miss") : ""}>
                <span aria-hidden="true">{r ? (r === "goal" ? "⚽" : "✕") : tr.num(i + 1)}</span>
                <span className="sr-only">{!r ? tr("زده نشده") : r === "goal" ? tr("گل") : tr("گل نشد")}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
