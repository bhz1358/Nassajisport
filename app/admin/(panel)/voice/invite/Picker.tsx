"use client";

import { useState } from "react";
import { SubmitButton } from "../../../ui-client";
import { saveInviteList, sendInvites } from "../actions";

export type Row = { id: string; name: string; phone: string; joined: string; via?: "bale" | "telegram" | "sms"; why?: string; listed: boolean; selectable: boolean };
const fa = (n: number) => n.toLocaleString("fa-IR");
const norm = (s: string) => s.replace(/ي/g, "ی").replace(/ك/g, "ک").replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).toLowerCase();
const SHOW = 200;
const GROUPS = [["", "همه"], ["listed", "لیست دعوت"], ["بله", "عضو با بله"], ["تلگرام", "عضو با تلگرام"], ["پیامک", "عضو با پیامک"]] as const;

/** The fans, to be ticked: kept as the invitation list, or written to now for an open room. */
export function Picker({ rows, rooms }: { rows: Row[]; rooms: { id: string; title: string }[] }) {
  const [on, setOn] = useState(() => new Set(rows.filter((r) => r.listed).map((r) => r.id)));
  const [q, setQ] = useState("");
  const [group, setGroup] = useState("");
  const [all, setAll] = useState(false);
  const found = rows.filter((r) => (!group || (group === "listed" ? r.listed : r.joined.includes(group))) && (!q.trim() || norm(`${r.name} ${r.phone}`).includes(norm(q.trim()))));
  const set = (ids: string[], add: boolean) => {
    const next = new Set(on);
    ids.forEach((id) => (add ? next.add(id) : next.delete(id)));
    setOn(next);
  };
  const reach = rows.filter((r) => !r.why && (all || on.has(r.id)));
  const sms = reach.filter((r) => r.via === "sms").length;
  const ids = [...on].join(",");
  return (
    <div className="a-card">
      <h2>انتخاب هواداران</h2>
      <div className="a-form-row">
        <label className="a-field"><span>جستجو</span><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="نام یا شماره" /></label>
        <label className="a-field"><span>نمایش</span><select value={group} onChange={(e) => setGroup(e.target.value)}>{GROUPS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
      </div>
      <p className="a-hint" style={{ margin: "10px 0" }}>
        {fa(on.size)} نفر انتخاب شده{" · "}
        <span className="a-checkall">
          <button type="button" className="a-link" onClick={() => set(found.filter((r) => r.selectable).map((r) => r.id), true)}>انتخاب این {fa(found.filter((r) => r.selectable).length)} نفر</button>
          <button type="button" className="a-link" onClick={() => set(found.map((r) => r.id), false)}>برداشتن تیک‌ها</button>
        </span>
      </p>
      <div className="a-table-wrap" style={{ maxHeight: 420, overflowY: "auto" }}>
        <table className="a-table">
          <thead><tr><th></th><th>نام</th><th>شماره</th><th>عضو با</th><th>دعوت</th></tr></thead>
          <tbody>
            {found.slice(0, SHOW).map((r) => (
              <tr key={r.id} className={r.selectable ? "" : "is-off"}>
                <td><input type="checkbox" id={`f-${r.id}`} checked={on.has(r.id)} disabled={!r.selectable && !on.has(r.id)} onChange={(e) => set([r.id], e.target.checked)} /></td>
                <td><label htmlFor={`f-${r.id}`}>{r.name}</label></td>
                <td dir="ltr">{r.phone}</td>
                <td>{r.joined}</td>
                <td>{r.why ?? (r.listed ? "در لیست" : "—")}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {found.length > SHOW && <p className="a-hint">{fa(SHOW)} نفر اول از {fa(found.length)} نفر؛ برای بقیه جستجو کنید.</p>}
      {!found.length && <p className="a-hint">هواداری با این مشخصات نیست.</p>}

      <form action={saveInviteList} style={{ marginTop: 14 }}>
        <input type="hidden" name="fans" value={ids} />
        <SubmitButton>ذخیرهٔ انتخاب‌شده‌ها به‌عنوان لیست دعوت</SubmitButton>
      </form>

      <h2 style={{ marginTop: 22 }}>ارسال دعوت همین حالا</h2>
      {rooms.length ? (
        <form action={sendInvites}>
          <input type="hidden" name="fans" value={ids} />
          <label className="a-field"><span>اتاق</span><select name="room">{rooms.map((r) => <option key={r.id} value={r.id}>{r.title}</option>)}</select></label>
          <label className="a-check"><input type="checkbox" name="all" checked={all} onChange={(e) => setAll(e.target.checked)} /> برای همهٔ هواداران ثبت‌نام‌کرده برود</label>
          <p className="a-hint" style={{ margin: "6px 0 12px" }}>
            برای {fa(reach.length)} نفر فرستاده می‌شود{sms ? `، که ${fa(sms)} نفرشان پیامک می‌گیرند (از اعتبار پنل پیامک)` : ""}. کسی که قبلاً به همین اتاق دعوت شده، دوباره پیام نمی‌گیرد.
          </p>
          <SubmitButton confirm={`دعوت برای حداکثر ${fa(reach.length)} نفر${sms ? ` (${fa(sms)} پیامک)` : ""} فرستاده شود؟`}>ارسال دعوت</SubmitButton>
        </form>
      ) : (
        <p className="a-hint">الان اتاقی باز نیست. لیست را ذخیره کنید؛ وقتی اتاقی ساخته شود، دعوت طبق تنظیم بالا خودکار می‌رود.</p>
      )}
    </div>
  );
}
