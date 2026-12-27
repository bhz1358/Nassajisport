"use client";

import Link, { useSitePath, useTr } from "@/lib/i18n/client";
import { useEffect, useState } from "react";

type Props = { q: string; options: { i: number; text: string }[] };
type Result = { ok: boolean; right: number; note?: string; points: number; streak: number };

const LETTERS = { fa: ["الف", "ب", "ج", "د"], en: ["A", "B", "C", "D"], ar: ["أ", "ب", "ج", "د"] };
const post = (url: string, body: object) =>
  fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), keepalive: true });

/**
 * Today's Nassaji question for a signed-in fan, once a day: shown a few seconds after a page
 * opens (not on the quiz page itself); the server notes it as seen, so it doesn't come back today.
 */
export function QuizPopup(props: Props) {
  const tr = useTr();
  const pathname = useSitePath();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (/^\/(quiz|penalty|crossword|rooms|predict\/login|story)\//.test(pathname)) return;
    const w = window as { __nsQuizShown?: boolean; __nsCard?: string };
    if (w.__nsQuizShown) return;
    const t = setTimeout(() => {
      if (w.__nsQuizShown || document.documentElement.hasAttribute("data-voice")) return;
      w.__nsQuizShown = true;
      w.__nsCard = location.pathname; // no other card on this page
      setOpen(true);
      post(tr.href("/go/quiz/"), { ev: "seen" }).catch(() => {});
    }, 3000);
    return () => clearTimeout(t);
  }, [pathname, tr]);

  if (!open) return null;

  const skip = () => {
    if (!result) post(tr.href("/go/quiz/"), { ev: "skip" }).catch(() => {});
    setOpen(false);
  };
  const answer = async (i: number) => {
    if (busy || result) return;
    setBusy(true);
    setPicked(i);
    setError("");
    try {
      const r = await post(tr.href("/go/quiz/"), { ev: "answer", choice: i });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error);
      setResult(j);
    } catch (e) {
      setError((e as Error).message || tr("ثبت نشد؛ دوباره امتحان کنید."));
      setPicked(null);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="quiz-pop-wrap" role="dialog" aria-modal="true" aria-labelledby="quiz-pop-title">
      <div className="quiz-pop panel">
        <button type="button" className="quiz-pop-x" aria-label={tr("بستن")} onClick={skip}>
          ×
        </button>
        <span className="quiz-pop-kicker">{tr("🧠 چالش امروز نساجی‌شناسی")}</span>
        <h2 id="quiz-pop-title" className="quiz-q">{props.q}</h2>
        <div className={`quiz-options${result ? " is-done" : ""}`}>
          {props.options.map((o, n) => (
            <button
              key={o.i}
              type="button"
              className={`quiz-option${result && o.i === result.right ? " is-right" : ""}${result && !result.ok && o.i === picked ? " is-chosen" : ""}`}
              disabled={busy || !!result}
              onClick={() => answer(o.i)}
            >
              <span className="quiz-letter">{LETTERS[tr.lang][n]}</span> {o.text}
              {result && o.i === result.right && " ✓"}
            </button>
          ))}
        </div>
        {error && <p className="fan-reporter-error">{error}</p>}
        {result ? (
          <>
            <p className="quiz-verdict">
              {result.ok ? tr("✅ آفرین! {0} امتیاز گرفتید.", tr.num(result.points)) : tr("❌ این بار نشد؛ جواب درست سبز شده.")}
              {result.streak > 1 && tr(" 🔥 {0} روز پشت سر هم", tr.num(result.streak))}
            </p>
            {result.note && <p className="quiz-note">💡 {result.note}</p>}
            <div className="quiz-pop-actions">
              <Link className="btn btn-primary btn-sm" href="/quiz/" onClick={() => setOpen(false)}>{tr("جدول نساجی‌شناس‌ها")}</Link>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setOpen(false)}>{tr("بستن")}</button>
            </div>
          </>
        ) : (
          <div className="quiz-pop-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={skip} disabled={busy}>{tr("رد شدن (امروز جواب نمی‌دهم)")}</button>
            <span className="muted">{tr("جواب درست ۱۰ امتیاز · فقط یک بار فرصت دارید")}</span>
          </div>
        )}
      </div>
    </div>
  );
}
