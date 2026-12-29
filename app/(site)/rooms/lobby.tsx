"use client";

import { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import { MAX_ABOUT } from "@/lib/voice-limits";
import { joinRoom, voicePost } from "./live";

/** Opens a room and walks the host into it. */
export function OpenRoom({ limit }: { limit: { max: number; minutes: number } }) {
  const tr = useTr();
  const router = useSiteRouter();
  const [title, setTitle] = useState("");
  const [about, setAbout] = useState("");
  const [closed, setClosed] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function open(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const url = tr.href("/go/voice/");
    const res = await voicePost<{ id: string }>(url, { ev: "open", title, about, on: closed });
    if (res.error) {
      setError(tr(res.error));
      setBusy(false);
      return;
    }
    void joinRoom(url, res.id);
    router.push(`/rooms/${res.id}/`);
  }
  return (
    <form className="vopen" onSubmit={open}>
      <label>
        <span>{tr("اسم اتاق")}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} minLength={3} required placeholder={tr("مثلاً: بعد از بازی امشب")} />
      </label>
      <label className="vopen-about">
        <span>{tr("شرح موضوع بحث")} <small>{tr("(دلخواه؛ هواداران پیش از ورود می‌خوانند)")}</small></span>
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={MAX_ABOUT} rows={3} placeholder={tr("مثلاً: دربارهٔ تعویض‌ها و ترکیب هفتهٔ بعد حرف می‌زنیم؛ هر کس ورزشگاه بوده هم تجربه‌اش را بگوید.")} />
      </label>
      <label className="vswitch"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /> <span>{tr("فقط دعوت‌شده‌ها بتوانند وارد شوند")}</span></label>
      <p className="muted">
        {limit.max ? tr("ظرفیت اتاق شما: {0} هوادار", tr.num(limit.max)) : tr("ظرفیت اتاق شما: نامحدود")} · {limit.minutes ? tr("زمان: {0} دقیقه", tr.num(limit.minutes)) : tr("زمان: نامحدود")}
      </p>
      <button className="btn btn-gold" disabled={busy}>{busy ? tr("در حال ساختن…") : tr("ساختن اتاق")}</button>
      {error && <p className="fan-reporter-error" role="alert">{error}</p>}
    </form>
  );
}

/** Asks the site's admin for the right to open rooms, or shows where the request stands. */
export function AskHost({ state }: { state: "asked" | "refused" | "none" }) {
  const tr = useTr();
  const [sent, setSent] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  if (sent || state === "asked") return <p className="vnote vask" role="status">{tr("درخواست شما به مدیر سایت رسید. وقتی اجازه بدهد، دکمهٔ ساختن اتاق در صفحهٔ کافه نساجی می‌آید.")}</p>;
  if (state === "refused") return <p className="vnote vask">{tr("درخواست قبلی شما پذیرفته نشد. یک هفته بعد می‌توانید دوباره درخواست بدهید.")}</p>;
  return (
    <form
      className="vopen"
      onSubmit={async (e) => {
        e.preventDefault();
        const res = await voicePost(tr.href("/go/voice/"), { ev: "ask", text });
        if (res.error) setError(tr(res.error));
        else setSent(true);
      }}
    >
      <label>
        <span>{tr("دربارهٔ چه موضوعی اتاق می‌سازید؟ (دلخواه)")}</span>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={60} minLength={3} placeholder={tr("مثلاً: بعد از بازی امشب")} />
      </label>
      <button className="btn btn-line">{tr("درخواست اجازهٔ ساخت اتاق")}</button>
      {error && <p className="fan-reporter-error" role="alert">{error}</p>}
    </form>
  );
}

/** The list of rooms stays fresh while the page is on screen. */
export function LobbyRefresh() {
  const router = useSiteRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), 15_000);
    return () => clearInterval(t);
  }, [router]);
  return null;
}
