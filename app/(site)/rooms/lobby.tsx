"use client";

import { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useEffect, useState } from "react";
import { joinRoom, voicePost } from "./live";

/** Opens a room and walks the host into it. */
export function OpenRoom() {
  const tr = useTr();
  const router = useSiteRouter();
  const [title, setTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function open(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const url = tr.href("/go/voice/");
    const res = await voicePost<{ id: string }>(url, { ev: "open", title });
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
        <span>{tr("موضوع اتاق")}</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} minLength={3} required placeholder={tr("مثلاً: بعد از بازی امشب")} />
      </label>
      <button className="btn btn-gold" disabled={busy}>{busy ? tr("در حال ساختن…") : tr("ساختن اتاق")}</button>
      {error && <p className="fan-reporter-error" role="alert">{error}</p>}
    </form>
  );
}

/** Asks the site's admin for the right to open rooms. */
export function AskHost({ asked }: { asked: boolean }) {
  const tr = useTr();
  const [sent, setSent] = useState(asked);
  const [error, setError] = useState("");
  if (sent) return <p className="vnote vask" role="status">{tr("درخواست شما به مدیر سایت رسید. وقتی اجازه بدهد، دکمهٔ ساختن اتاق همین‌جا می‌آید.")}</p>;
  return (
    <p className="vask">
      <button
        type="button"
        className="btn btn-line"
        onClick={async () => {
          const res = await voicePost(tr.href("/go/voice/"), { ev: "ask" });
          if (res.error) setError(tr(res.error));
          else setSent(true);
        }}
      >
        {tr("درخواست اجازهٔ ساخت اتاق")}
      </button>
      {error && <span className="fan-reporter-error" role="alert">{error}</span>}
    </p>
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
