"use client";

import Link, { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useEffect, useRef, useState } from "react";
import { FanAvatar } from "../../predict/FanAvatar";
import { joinRoom, leaveRoom, playSound, setMic, useVoice, voicePost, type Person } from "../live";
import { MicIcon } from "../MicIcon";
import { InviteSheet } from "./InviteSheet";

type Props = { id: string; title: string; host: string; mine: boolean; /** May invite fans by name or all of them. */ invites: boolean; count: number; login?: { href: string; label: string; text: string } };

export function RoomView({ id, title, host, mine, invites, count, login }: Props) {
  const tr = useTr();
  const router = useSiteRouter();
  const v = useVoice();
  const url = tr.href("/go/voice/");
  const here = v.id === id;
  const inside = here && (v.status === "live" || v.status === "again");
  const [msg, setMsg] = useState("");
  const [picked, setPicked] = useState<string>();
  const [reporting, setReporting] = useState<{ who?: string } | undefined>();
  const [copied, setCopied] = useState(false);
  const [inviting, setInviting] = useState(false);
  const me = v.people.find((p) => p.me);
  const role = me?.role ?? "listener";
  const wasRole = useRef(role);

  // Told once when the host gives the microphone or takes it back.
  useEffect(() => {
    if (!inside) return;
    if (wasRole.current === "listener" && role === "speaker") setMsg("نوبت شماست! دکمهٔ میکروفون را بزنید و حرف بزنید.");
    if (wasRole.current === "speaker" && role === "listener") setMsg("به شنونده‌ها برگشتید.");
    wasRole.current = role;
  }, [role, inside]);

  // The room closed while the fan was in it: the page shows that it is over.
  const ended = here && v.status === "idle" && !!v.note;
  useEffect(() => {
    if (ended) router.refresh();
  }, [ended, router]);

  const act = async (body: object) => {
    setMsg("");
    const res = await voicePost(url, { id, ...body });
    if (res.error) setMsg(res.error);
    return !res.error;
  };

  const share = async () => {
    const link = location.href.split(/[?#]/)[0];
    try {
      if (navigator.share) return await navigator.share({ title, url: link });
      await navigator.clipboard.writeText(link);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {}
  };

  if (!inside)
    return (
      <div className="vdoor">
        {here && v.note && <p className="vnote" role="status">{tr(v.note)}</p>}
        <p>{tr("مدیر: {0}", host)} · {tr("{0} نفر در اتاق", tr.num(count))}</p>
        {login ? (
          <>
            <p>{login.text}</p>
            <Link href={login.href} className="btn btn-gold">{login.label}</Link>
          </>
        ) : (
          <>
            <p className="muted">{mine ? tr("شما مدیر این اتاق هستید.") : tr("با میکروفون بسته وارد می‌شوید و کسی صدای شما را نمی‌شنود.")}</p>
            <button type="button" className="btn btn-gold" disabled={v.status === "joining"} onClick={() => joinRoom(url, id)}>
              {here && v.status === "joining" ? tr("در حال وصل شدن…") : tr("ورود به اتاق")}
            </button>
          </>
        )}
      </div>
    );

  const stage = v.people.filter((p) => p.role !== "listener").sort((a, b) => Number(b.role === "host") - Number(a.role === "host"));
  const crowd = v.people.filter((p) => p.role === "listener");
  const hands = crowd.filter((p) => p.hand).sort((a, b) => a.hand - b.hand);
  const who = v.people.find((p) => p.id === picked);
  const face = (p: Person, size: number) => (
    <li key={p.id}>
      <button type="button" className={`vface${p.talking ? " is-talking" : ""}`} onClick={() => setPicked(p.me ? undefined : p.id)} aria-disabled={p.me}>
        <span className="vface-pic">
          <FanAvatar name={p.name} src={p.avatar} size={size} />
          {p.role !== "listener" && !p.mic && <i className="vface-off"><MicIcon off size={14} /></i>}
          {p.hand > 0 && <i className="vface-hand" aria-label={tr("دست بلند کرده")}>✋</i>}
        </span>
        <span className="vface-name">{p.role === "host" && "⭐ "}{p.me ? tr("شما") : tr.fan(p.name)}</span>
      </button>
    </li>
  );

  return (
    <div className="vlive">
      {v.status === "again" && <p className="vnote" role="status">{tr("در حال وصل شدن دوباره…")}</p>}
      {v.silent && <button type="button" className="btn btn-gold" onClick={playSound}>{tr("🔊 برای شنیدن صدا بزنید")}</button>}
      <h2 className="vhead">{tr("سخنران‌ها")}</h2>
      <ul className="vstage">{stage.map((p) => face(p, 72))}</ul>

      {mine && hands.length > 0 && (
        <div className="vhands">
          <h2 className="vhead">{tr("✋ منتظر نوبت ({0})", tr.num(hands.length))}</h2>
          <ul>
            {hands.map((p) => (
              <li key={p.id}>
                <FanAvatar name={p.name} src={p.avatar} size={34} />
                <span>{tr.fan(p.name)}</span>
                <button type="button" className="btn btn-gold" onClick={() => act({ ev: "speaker", who: p.id, on: true })}>{tr("نوبت بده")}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <h2 className="vhead">{tr("شنونده‌ها ({0})", tr.num(crowd.length))}</h2>
      {crowd.length ? <ul className="vcrowd">{crowd.map((p) => face(p, 50))}</ul> : <p className="muted">{tr("هنوز شنونده‌ای نیست؛ لینک اتاق را برای دوستانتان بفرستید.")}</p>}

      {who && (
        <div className="vsheet" role="dialog" aria-label={tr.fan(who.name)}>
          <strong>{tr.fan(who.name)}</strong>
          <div>
            {mine && who.role === "listener" && <button type="button" className="btn btn-line" onClick={() => (setPicked(undefined), act({ ev: "speaker", who: who.id, on: true }))}>{tr("نوبت بده")}</button>}
            {mine && who.role === "speaker" && who.mic && <button type="button" className="btn btn-line" onClick={() => (setPicked(undefined), act({ ev: "mute", who: who.id }))}>{tr("بستن میکروفون")}</button>}
            {mine && who.role === "speaker" && <button type="button" className="btn btn-line" onClick={() => (setPicked(undefined), act({ ev: "speaker", who: who.id, on: false }))}>{tr("برگشت به شنونده‌ها")}</button>}
            {mine && who.role !== "host" && (
              <button type="button" className="btn btn-line is-bad" onClick={() => confirm(tr("{0} از اتاق بیرون شود؟ دیگر نمی‌تواند به این اتاق برگردد.", tr.fan(who.name))) && (setPicked(undefined), act({ ev: "out", who: who.id }))}>{tr("بیرون کردن")}</button>
            )}
            <button type="button" className="btn btn-line" onClick={() => (setReporting({ who: who.id }), setPicked(undefined))}>{tr("گزارش")}</button>
            <button type="button" className="btn btn-line" onClick={() => setPicked(undefined)}>{tr("بستن")}</button>
          </div>
        </div>
      )}

      {reporting && (
        <form
          className="vsheet"
          onSubmit={async (e) => {
            e.preventDefault();
            const text = String(new FormData(e.currentTarget).get("text") ?? "");
            if (await act({ ev: "report", who: reporting.who, text })) {
              setReporting(undefined);
              setMsg("گزارش شما به مدیر سایت رسید؛ ممنون.");
            }
          }}
        >
          <label>
            <strong>{tr("چه شده است؟")}</strong>
            <textarea name="text" rows={2} maxLength={300} minLength={3} required autoFocus />
          </label>
          <div>
            <button className="btn btn-gold">{tr("فرستادن گزارش")}</button>
            <button type="button" className="btn btn-line" onClick={() => setReporting(undefined)}>{tr("انصراف")}</button>
          </div>
        </form>
      )}

      {inviting && <InviteSheet url={url} id={id} onShare={share} copied={copied} onClose={() => setInviting(false)} />}

      <div className="vdock">
        {msg && <p className="vnote" role="status">{tr(msg)}</p>}
        <div>
          {role !== "listener" ? (
            <button type="button" className={`vmic${me?.mic ? " is-on" : ""}`} aria-pressed={!!me?.mic} onClick={async () => setMsg((await setMic(!me?.mic)) ?? "")}>
              <MicIcon off={!me?.mic} size={26} /> {me?.mic ? tr("میکروفون باز است") : tr("میکروفون بسته است")}
            </button>
          ) : (
            <button type="button" className={`vmic is-hand${me?.hand ? " is-on" : ""}`} aria-pressed={!!me?.hand} onClick={() => act({ ev: "hand", on: !me?.hand })}>
              ✋ {me?.hand ? tr("پایین آوردن دست") : tr("می‌خواهم حرف بزنم")}
            </button>
          )}
          <button type="button" className="btn btn-line" onClick={() => leaveRoom()}>{tr("خروج از اتاق")}</button>
        </div>
        <div className="vmore">
          <button
            type="button"
            onClick={() => (invites ? setInviting(true) : share())}
          >
            {copied ? tr("کپی شد") : tr("دعوت از هواداران")}
          </button>
          {role === "speaker" && <button type="button" onClick={() => me && act({ ev: "speaker", who: me.id, on: false })}>{tr("برگشت به شنونده‌ها")}</button>}
          <button type="button" onClick={() => setReporting({})}>{tr("گزارش اتاق")}</button>
          {mine && <button type="button" className="is-bad" onClick={() => confirm(tr("اتاق برای همه بسته شود؟")) && act({ ev: "end" })}>{tr("بستن اتاق برای همه")}</button>}
        </div>
      </div>
    </div>
  );
}
