"use client";

import { useEffect, useRef, useState } from "react";
import { useSiteRouter, useTr } from "@/lib/i18n/client";
import { FanAvatar } from "../../predict/FanAvatar";
import { voicePost } from "../live";
import { ToolIcon } from "../art";
import { Sheet } from "./Sheet";

type Choices = { fans: { id: string; name: string; avatar?: string }[]; more: number; total: number; invited: number };

type Props = {
  url: string; id: string; title: string; onClose: () => void;
  /** May invite chosen fans or all of them with a message. */
  byName: boolean;
  /** May decide who comes in: the host and the admin. */
  rules: boolean;
  locked: boolean;
  linkKey?: string;
};

/** Inviting fans: with the room's link, by name, or all of them; and whether only they may come in. */
export function InviteSheet({ url, id, title, byName, rules, locked, linkKey, onClose }: Props) {
  const tr = useTr();
  const router = useSiteRouter();
  const [q, setQ] = useState("");
  const [round, setRound] = useState(0);
  const [data, setData] = useState<Choices>();
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [copied, setCopied] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const link = `${location.origin}${location.pathname}${linkKey ? `?k=${linkKey}` : ""}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      // Some app browsers don't allow that; the old way works in them.
      field.current?.select();
      if (!document.execCommand("copy")) return setNote(tr("کپی نشد؛ لینک را از کادر بالا انتخاب و کپی کنید."));
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };
  const lock = async (locked: boolean) => {
    setBusy(true);
    setNote("");
    const res = await voicePost(url, { ev: "lock", id, on: locked });
    setBusy(false);
    if (res.error) return setNote(tr(res.error));
    router.refresh();
  };

  useEffect(() => {
    if (!byName) return;
    let old = false;
    const t = setTimeout(async () => {
      const res = await voicePost<Choices>(url, { ev: "fans", id, q });
      if (old) return;
      if (res.error) setNote(res.error);
      else setData(res);
    }, q ? 250 : 0);
    return () => {
      old = true;
      clearTimeout(t);
    };
  }, [url, id, q, round, byName]);

  const send = async (who: { all: true } | { ids: string[] }) => {
    setBusy(true);
    setNote("");
    const res = await voicePost<{ sent: number }>(url, { ev: "invite", id, ...who });
    setBusy(false);
    if (res.error) return setNote(tr(res.error));
    setNote(res.sent ? tr("دعوت برای {0} نفر در حال ارسال است.", tr.num(res.sent)) : tr("کسی برای دعوت نماند؛ یا قبلاً دعوت شده‌اند یا راه ارسال ندارند."));
    setOn(new Set());
    setRound((n) => n + 1);
  };
  const flip = (fan: string) => {
    const next = new Set(on);
    if (!next.delete(fan)) next.add(fan);
    setOn(next);
  };

  return (
    <Sheet label={tr("دعوت از هواداران")} className="vinvite" onClose={onClose}>
      <div className="vsheet-top"><strong>{tr("دعوت از هواداران")}</strong><button type="button" onClick={onClose} aria-label={tr("بستن")}><ToolIcon name="close" size={22} /></button></div>
      <input ref={field} className="vlink" value={link} readOnly dir="ltr" aria-label={tr("لینک دعوت")} onFocus={(e) => e.currentTarget.select()} />
      <div className="vsheet-row">
        <button type="button" className="btn btn-gold" onClick={copy}><ToolIcon name="link" size={20} /> {copied ? tr("کپی شد") : tr("کپی لینک دعوت")}</button>
        {typeof navigator.share === "function" && <button type="button" className="btn btn-line" onClick={() => navigator.share({ title, url: link }).catch(() => {})}>{tr("فرستادن لینک")}</button>}
      </div>
      {rules && (
        <>
          <label className="vswitch"><input type="checkbox" checked={locked} disabled={busy} onChange={(e) => lock(e.target.checked)} /> <span>{tr("فقط دعوت‌شده‌ها بتوانند وارد شوند")}</span></label>
          <p className="muted">{locked ? tr("فقط کسانی که دعوتشان کرده‌اید یا این لینک را دارند وارد می‌شوند. لینک را فقط به خودشان بدهید.") : tr("الان هر هوادار ثبت‌نام‌کرده می‌تواند وارد شود.")}</p>
          {locked && <button type="button" className="btn btn-line" disabled={busy} onClick={() => confirm(tr("لینک تازه ساخته شود؟ لینک قبلی دیگر کسی را راه نمی‌دهد.")) && lock(true)}>{tr("ساختن لینک تازه")}</button>}
        </>
      )}
      {byName && <>
      <strong>{tr("انتخاب هوادار")}</strong>
      <div className="vsheet-row">
        <button type="button" className="btn btn-gold" disabled={busy || !data?.total} onClick={() => data && confirm(tr("برای همهٔ {0} هوادار دعوت فرستاده شود؟", tr.num(data.total))) && send({ all: true })}>
          <ToolIcon name="invite" size={20} /> {tr("همهٔ هواداران ({0} نفر)", tr.num(data?.total ?? 0))}
        </button>
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("جستجوی نام")} aria-label={tr("جستجوی نام")} maxLength={40} />
      {data && (data.fans.length ? (
        <ul>
          {data.fans.map((f) => (
            <li key={f.id}>
              <label><input type="checkbox" checked={on.has(f.id)} onChange={() => flip(f.id)} /><FanAvatar name={f.name} src={f.avatar} size={34} />{tr.fan(f.name)}</label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted">{tr("هواداری برای دعوت پیدا نشد.")}</p>
      ))}
      {!!data?.more && <p className="muted">{tr("و {0} نفر دیگر؛ نامشان را جستجو کنید.", tr.num(data.more))}</p>}
      {on.size > 0 && <button type="button" className="btn btn-gold" disabled={busy} onClick={() => send({ ids: [...on] })}>{tr("دعوت {0} نفر انتخاب‌شده", tr.num(on.size))}</button>}
      <p className="muted">{tr("دعوت در بله یا تلگرام به هوادار می‌رسد.")}{!!data?.invited && ` ${tr("تا الان {0} نفر به این اتاق دعوت شده‌اند.", tr.num(data.invited))}`}</p>
      </>}
      {note && <p className="vnote" role="status">{note}</p>}
    </Sheet>
  );
}
