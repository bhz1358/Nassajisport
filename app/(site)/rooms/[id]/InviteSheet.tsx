"use client";

import { useEffect, useState } from "react";
import { useTr } from "@/lib/i18n/client";
import { FanAvatar } from "../../predict/FanAvatar";
import { voicePost } from "../live";
import { ToolIcon } from "../art";
import { Sheet } from "./Sheet";

type Choices = { fans: { id: string; name: string; avatar?: string }[]; more: number; total: number; invited: number };

/** The host or the admin invites fans: chosen ones, all of them, or with the room's link. */
export function InviteSheet({ url, id, copied, onShare, onClose }: { url: string; id: string; copied: boolean; onShare: () => void; onClose: () => void }) {
  const tr = useTr();
  const [q, setQ] = useState("");
  const [round, setRound] = useState(0);
  const [data, setData] = useState<Choices>();
  const [on, setOn] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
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
  }, [url, id, q, round]);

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
      <strong>{tr("دعوت از هواداران")}</strong>
      <div className="vsheet-row">
        <button type="button" className="btn btn-gold" disabled={busy || !data?.total} onClick={() => data && confirm(tr("برای همهٔ {0} هوادار دعوت فرستاده شود؟", tr.num(data.total))) && send({ all: true })}>
          <ToolIcon name="invite" size={20} /> {tr("همهٔ هواداران ({0} نفر)", tr.num(data?.total ?? 0))}
        </button>
        <button type="button" className="btn btn-line" onClick={onShare}><ToolIcon name="link" size={20} /> {copied ? tr("کپی شد") : tr("فرستادن لینک")}</button>
        <button type="button" className="btn btn-line" onClick={onClose}>{tr("بستن")}</button>
      </div>
      <strong>{tr("انتخاب هوادار")}</strong>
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
      {note && <p className="vnote" role="status">{note}</p>}
      <p className="muted">{tr("دعوت در بله یا تلگرام به هوادار می‌رسد.")}{!!data?.invited && ` ${tr("تا الان {0} نفر به این اتاق دعوت شده‌اند.", tr.num(data.invited))}`}</p>
    </Sheet>
  );
}
