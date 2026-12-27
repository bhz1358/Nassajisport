"use client";

import Link, { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cellsOf, letter } from "@/lib/crossword-rules";
import type { CrosswordView } from "@/lib/crossword-view";

// The letters of a Persian keyboard, and the same places on an English one.
const ROWS = ["ضصثقفغعهخحجچ", "شسیبلاتنمکگ", "ظطزژرذدپو"];
const LATIN: Record<string, string> = Object.fromEntries([..."qwertyuiop[]asdfghjkl;'zxcvbnm,"].map((k, i) => [k, [..."ضصثقفغعهخحجچشسیبلاتنمکگظطزرذدپو"][i]]));

const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};

type Props = { first?: CrosswordView; minutes: number; /** The rules, shown until the clock starts. */ children: React.ReactNode; login?: { href: string; label: string; text: string } };

export function Crossword({ first, minutes, login, children }: Props) {
  const tr = useTr();
  const [view, setView] = useState(first);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (view) return <Board view={view} onView={setView} />;

  const start = async () => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch(tr.href("/go/crossword/"), { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"ev":"start"}' });
      const j = await r.json().catch(() => ({}));
      if (r.ok) setView(j);
      else setError(j.error || tr("ثبت نشد؛ دوباره امتحان کنید."));
    } catch {
      setError(tr("ثبت نشد؛ دوباره امتحان کنید."));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
    {children}
    <div className="cw-start">
      <span className="cw-big">{tr("{0} دقیقه", tr.num(minutes))}</span>
      {login ? (
        <>
          <p>{login.text}</p>
          <Link className="btn btn-primary" href={login.href}>{login.label}</Link>
        </>
      ) : (
        <>
          <p>{tr("با زدن دکمه، زمان شروع می‌شود و با بستن صفحه هم نمی‌ایستد.")}</p>
          <button type="button" className="btn btn-primary" onClick={start} disabled={busy}>{tr("شروع جدول")}</button>
        </>
      )}
      {error && <p className="fan-reporter-error">{error}</p>}
    </div>
    </>
  );
}

function Board({ view, onView }: { view: CrosswordView; onView: (v: CrosswordView) => void }) {
  const tr = useTr();
  const router = useSiteRouter();
  const p = view.puzzle;
  const over = !!view.done;
  const words = useMemo(() => p.words.map((w) => ({ ...w, cells: cellsOf(p, w) })), [p]);
  const numbers = useMemo(() => new Map(words.map((w) => [w.cells[0], w.n])), [words]);
  const used = useMemo(() => new Set(words.flatMap((w) => w.cells)), [words]);

  const [letters, setLetters] = useState(() => [...view.letters]);
  const [at, setAt] = useState({ word: 0, i: 0 });
  const [wrong, setWrong] = useState<Set<number>>(new Set());
  const [checks, setChecks] = useState(view.checks);
  const [note, setNote] = useState("");
  const [left, setLeft] = useState(view.left);
  const latest = useRef(letters);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const ended = useRef(over);
  const top = useRef<HTMLDivElement>(null);
  const board = useRef<HTMLDivElement>(null);

  const word = words[at.word];
  const cell = word.cells[at.i];

  // Requests go one after the other, so older letters never replace newer ones.
  const send = useCallback(
    (ev: "save" | "check" | "end") => {
      clearTimeout(timer.current);
      const run = async () => {
        const r = await fetch(tr.href("/go/crossword/"), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ev, letters: latest.current.map((c) => c || ".").join("") }),
          keepalive: true,
        });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || tr("ثبت نشد؛ دوباره امتحان کنید."));
        if (j.done && !over) {
          ended.current = true;
          onView(j);
          router.refresh();
        }
        return j as CrosswordView & { wrong?: number[] };
      };
      const next = queue.current.then(run, run);
      queue.current = next.catch(() => {});
      return next;
    },
    [tr, router, onView, over],
  );

  const finish = useCallback(() => {
    if (ended.current) return;
    ended.current = true;
    send("end").catch((e: Error) => {
      ended.current = false;
      setNote(e instanceof TypeError ? tr("اتصال قطع است؛ دوباره امتحان می‌کنیم.") : e.message);
    });
  }, [send, tr]);

  useEffect(() => {
    if (over) return;
    const until = Date.now() + view.left;
    let tries = 0;
    const id = setInterval(() => {
      const ms = Math.max(0, until - Date.now());
      setLeft(ms);
      // Without a connection it is tried again every few seconds.
      if (!ms && tries++ % 8 === 0) finish();
    }, 500);
    const hide = () => document.visibilityState === "hidden" && !ended.current && send("save").catch(() => {});
    document.addEventListener("visibilitychange", hide);
    return () => {
      clearInterval(id);
      clearTimeout(timer.current);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [over, view.left, finish, send]);

  // On a phone the clock, the grid and the keys fit on one screen from here.
  useEffect(() => {
    if (!over) top.current?.scrollIntoView({ block: "start" });
  }, [over]);

  const closed = over || left <= 0;
  const put = (c: string, target = cell) => {
    if (closed) return;
    const next = [...latest.current];
    next[target] = c;
    latest.current = next;
    setLetters(next);
    setNote("");
    if (wrong.has(target)) setWrong(new Set([...wrong].filter((x) => x !== target)));
    clearTimeout(timer.current);
    // A full grid is sent at once: a right one ends the clock.
    const full = [...used].every((x) => next[x] !== ".");
    timer.current = setTimeout(() => send("save").catch(() => {}), full ? 0 : 1500);
  };
  const type = (c: string) => {
    put(c);
    if (at.i < word.cells.length - 1) setAt({ ...at, i: at.i + 1 });
  };
  const back = () => {
    if (letters[cell] !== ".") return put(".");
    if (at.i > 0) {
      put(".", word.cells[at.i - 1]);
      setAt({ ...at, i: at.i - 1 });
    }
  };
  const goWord = (step: number) => setAt({ word: (at.word + step + words.length) % words.length, i: 0 });
  const tapCell = (c: number) => {
    const here = words.flatMap((w, n) => (w.cells.includes(c) ? [n] : []));
    // A second tap on a crossing turns to the other word.
    const n = c === cell && here.length > 1 ? here.find((x) => x !== at.word)! : here.includes(at.word) ? at.word : here[0];
    setAt({ word: n, i: words[n].cells.indexOf(c) });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const move = { ArrowLeft: 1, ArrowRight: -1, ArrowDown: p.w, ArrowUp: -p.w }[e.key];
    if (move) {
      const to = cell + move;
      const sameRow = Math.floor(to / p.w) === Math.floor(cell / p.w);
      if (used.has(to) && (Math.abs(move) === p.w || sameRow)) {
        const down = Math.abs(move) === p.w;
        const n = words.findIndex((w) => w.down === down && w.cells.includes(to));
        const m = n >= 0 ? n : words.findIndex((w) => w.cells.includes(to));
        setAt({ word: m, i: words[m].cells.indexOf(to) });
      }
    } else if (e.key === "Backspace") back();
    else if (e.key === "Enter") goWord(1);
    else {
      const c = letter(e.key) || LATIN[e.key.toLowerCase()];
      if (!c) return;
      type(c);
    }
    e.preventDefault();
  };
  const check = async () => {
    setNote("");
    try {
      const j = await send("check");
      setChecks(j.checks);
      setWrong(new Set(j.wrong));
      if (!j.done) setNote(j.wrong?.length ? tr("{0} خانه اشتباه است و قرمز شده.", tr.num(j.wrong.length)) : tr("تا این‌جا همه درست است ✅"));
    } catch (e) {
      setNote(e instanceof TypeError ? tr("ثبت نشد؛ دوباره امتحان کنید.") : (e as Error).message);
    }
  };

  const d = view.done;
  return (
    <div className="cw" ref={top}>
      {d ? (
        <div className="cw-result" role="status">
          <strong>{d.solved ? tr("🏆 آفرین! جدول را کامل حل کردید.") : tr("⏱ زمان این جدول تمام شد.")}</strong>
          <p>{tr("{0} کلمه از {1} درست · {2} امتیاز · زمان {3}", tr.num(d.words), tr.num(words.length), tr.num(d.points), tr.digits(clock(Math.floor(d.ms / 1000) * 1000)))}</p>
          <p className="muted">{tr("جواب‌ها در جدول آمده و خانه‌هایی که درست نبود قرمز است. جدول بعدی شنبه می‌آید.")}</p>
        </div>
      ) : (
        <div className={`cw-bar${left < 60_000 ? " is-late" : ""}`}>
          <b className="cw-clock" role="timer" dir="ltr">{tr.digits(clock(left))}</b>
          <button type="button" className="btn btn-ghost btn-sm" onClick={check} disabled={closed || checks < 1}>{tr("بررسی ({0})", tr.num(checks))}</button>
          <button type="button" className="btn btn-ghost btn-sm" disabled={closed} onClick={() => window.confirm(tr("جدول را با همین جواب‌ها تمام می‌کنید؟")) && finish()}>{tr("پایان جدول")}</button>
        </div>
      )}

      <div
        ref={board}
        className="cw-grid"
        dir="rtl"
        lang="fa"
        style={{ gridTemplate: `repeat(${p.h}, minmax(0, 1fr)) / repeat(${p.w}, minmax(0, 1fr))`, aspectRatio: `${p.w} / ${p.h}` }}
        tabIndex={closed ? -1 : 0}
        role="group"
        aria-label={tr("جدول کلمات؛ با صفحه‌کلید بنویسید و با کلیدهای جهت جابه‌جا شوید")}
        onKeyDown={closed ? undefined : onKey}
      >
        {Array.from({ length: p.w * p.h }, (_, c) => {
          if (!used.has(c)) return <span key={c} className="cw-void" />;
          const shown = view.right ? view.right[c] : letters[c];
          const bad = view.right ? letters[c] !== view.right[c] : wrong.has(c);
          const cls = ["cw-cell", bad && "is-wrong", !closed && word.cells.includes(c) && "is-word", !closed && c === cell && "is-here"].filter(Boolean).join(" ");
          return (
            <span key={c} className={cls} onClick={closed ? undefined : () => tapCell(c)}>
              {numbers.has(c) && <small>{tr.lang === "en" ? numbers.get(c) : tr.num(numbers.get(c)!)}</small>}
              {shown !== "." && shown}
            </span>
          );
        })}
      </div>

      {!d && (
        <>
          <p className="cw-note" role="status">{left <= 0 ? note || tr("زمان تمام شد؛ در حال ثبت…") : note}</p>
          <div className="cw-clue">
            <button type="button" aria-label={tr("سؤال قبلی")} onClick={() => goWord(-1)}>‹</button>
            <p dir="rtl" lang="fa" aria-live="polite">
              <small>{word.down ? tr("عمودی") : tr("افقی")} {tr.num(word.n)} · {tr("{0} حرف", tr.num(word.len))}</small>
              {word.clue}
            </p>
            <button type="button" aria-label={tr("سؤال بعدی")} onClick={() => goWord(1)}>›</button>
          </div>
          <div className="cw-keys" dir="rtl" lang="fa">
            {ROWS.map((r, i) => (
              <div key={i}>
                {[...r].map((c) => (
                  <button key={c} type="button" disabled={closed} onClick={() => type(c)}>{c}</button>
                ))}
                {i === 2 && <button type="button" className="is-wide" disabled={closed} aria-label={tr("پاک کردن")} onClick={back}>⌫</button>}
              </div>
            ))}
          </div>
        </>
      )}

      <div className="cw-lists">
        {[false, true].map((down) => (
          <section key={String(down)}>
            <h2>{down ? tr("عمودی") : tr("افقی")}</h2>
            <ol dir="rtl" lang="fa">
              {words.map((w, n) => {
                if (w.down !== down) return null;
                const full = !d && w.cells.every((c) => letters[c] !== ".");
                return (
                  <li key={n}>
                    <button type="button" disabled={closed} className={`${n === at.word && !closed ? "is-here" : ""}${full ? " is-full" : ""}`} onClick={() => { setAt({ word: n, i: 0 }); board.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }}>
                      <b>{tr.num(w.n)}</b> <span>{w.clue} <small>({tr.num(w.len)})</small></span>
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}
