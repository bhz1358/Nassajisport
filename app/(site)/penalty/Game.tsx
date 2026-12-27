"use client";

import Link, { useTr } from "@/lib/i18n/client";
import { useState } from "react";
import type { PenaltyResult } from "@/lib/penalty-rules";

type Shot = { zone: number; keeper: number; result: PenaltyResult };
type Stats = { shots: number; goals: number; percent: number };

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

/** The goal, the keeper and one ball. `first`: the shot already taken in this round. */
export function PenaltyGame({ first, stats: initial, login }: { first?: Shot; stats: Stats; login?: { href: string; label: string; text: string } }) {
  const tr = useTr();
  const [shot, setShot] = useState<Shot | undefined>(first);
  const [done, setDone] = useState(!!first);
  const [busy, setBusy] = useState(false);
  const [again, setAgain] = useState(false);
  const [stats, setStats] = useState(initial);
  const [error, setError] = useState("");

  const take = async (zone: number) => {
    if (busy || shot) return;
    setBusy(true);
    setError("");
    try {
      const r = await fetch(tr.href("/go/penalty/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ zone }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || tr("ثبت نشد؛ دوباره امتحان کنید."));
      setShot({ zone: j.zone, keeper: j.keeper, result: j.result });
      setAgain(!!j.again);
      setTimeout(() => {
        setStats(j.stats);
        setDone(true);
      }, FLIGHT + 150);
    } catch (e) {
      // A lost connection throws the browser's own (English) words.
      setError(e instanceof TypeError ? tr("ثبت نشد؛ دوباره امتحان کنید.") : (e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pen">
      <div className={`pen-field${first ? " is-still" : ""}${done && shot ? ` is-${shot.result}` : ""}`} dir="ltr">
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
          <p>{tr("یک جای دروازه را بزنید. فقط یک ضربه دارید!")}</p>
        ) : done ? (
          <>
            <p>
              {again && `${tr("ضربهٔ خود را قبلاً زده‌اید؛ این نتیجهٔ همان است.")} `}
              {shot.result === "goal" ? tr("⚽ آفرین! دروازه‌بان را شکست دادید.") : shot.result === "save" ? tr("🧤 دروازه‌بان سمت شما را درست حدس زد.") : tr("توپ از بالای دروازه رفت.")}
            </p>
            <p className="muted">{tr("هر هوادار یک ضربه دارد و ضربهٔ شما ثبت شد.")}</p>
          </>
        ) : (
          <p>{tr("توپ در راه است…")}</p>
        )}
      </div>

      {stats.shots > 0 && (
        <dl className="pen-stats">
          <div><dt>{tr("ضربه")}</dt><dd>{tr.num(stats.shots)}</dd></div>
          <div><dt>{tr("گل")}</dt><dd>{tr.num(stats.goals)}</dd></div>
          <div><dt>{tr("درصد گل")}</dt><dd>{tr("{0}٪", tr.num(stats.percent))}</dd></div>
        </dl>
      )}
    </div>
  );
}
