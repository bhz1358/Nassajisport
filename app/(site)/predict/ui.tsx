import { useTr } from "@/lib/i18n/server";
import { getFans } from "@/lib/fans";
import type { LeaderRow } from "@/lib/predict-score";

/** A fan's photo, or the first letter of their name on a coloured circle. */
/** The first letter of a real name; none for the placeholder «هوادار ۱۲۳۴» (a digit would look like a dot). */
const initialOf = (name: string) => {
  const c = [...name.replace(/^هوادار\s*/, "").trim()][0];
  return c && /\p{L}/u.test(c) ? c : undefined;
};

export function FanAvatar({ name, src, size = 32, className = "" }: { name: string; src?: string; size?: number; className?: string }) {
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt="" width={size} height={size} className={`fan-avatar ${className}`} style={{ width: size, height: size }} loading="lazy" />;
  }
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);
  return (
    <span className={`fan-avatar is-letter ${className}`} style={{ width: size, height: size, fontSize: size * 0.42, background: `hsl(${hue} 45% 32%)` }} aria-hidden="true">
      {initialOf(name) ?? (
        <svg viewBox="0 0 24 24" width="60%" height="60%" aria-hidden="true">
          <circle cx="12" cy="8.5" r="4" fill="none" stroke="currentColor" strokeWidth="1.8" />
          <path d="M4.5 20c1.4-3.6 4.2-5.4 7.5-5.4s6.1 1.8 7.5 5.4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )}
    </span>
  );
}

const MEDALS = [
  { id: "gold", label: "اول", stops: ["#fff6c2", "#f0c24b", "#a8720f"] },
  { id: "silver", label: "دوم", stops: ["#ffffff", "#c9ced6", "#7c8490"] },
  { id: "bronze", label: "سوم", stops: ["#ffe0c2", "#cd8a52", "#7a4520"] },
];

/** A cup in gold, silver or bronze with its place on it. */
export function Trophy({ place, size = 44 }: { place: 1 | 2 | 3; size?: number }) {
  const tr = useTr();
  const m = MEDALS[place - 1];
  const g = `cup-${m.id}`;
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} className={`trophy trophy-${m.id}`} role="img" aria-label={tr("کاپ {0}", tr(m.label))}>
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={m.stops[0]} />
          <stop offset="0.45" stopColor={m.stops[1]} />
          <stop offset="1" stopColor={m.stops[2]} />
        </linearGradient>
      </defs>
      <path d="M18 12h-7c0 9 4 14 10 15M46 12h7c0 9-4 14-10 15" fill="none" stroke={`url(#${g})`} strokeWidth="4" strokeLinecap="round" />
      <path d="M17 7h30v15c0 9.4-6.7 17-15 17s-15-7.6-15-17z" fill={`url(#${g})`} />
      <path d="M22 10h6v12c0 5 1.5 8.5 4 10.5-5.5-.5-10-5.5-10-12.5z" fill="#fff" opacity="0.35" />
      <rect x="28.5" y="38" width="7" height="8" fill={`url(#${g})`} />
      <rect x="21" y="45" width="22" height="5" rx="1.5" fill={`url(#${g})`} />
      <rect x="17" y="50" width="30" height="7" rx="2" fill={m.stops[2]} />
      <text x="32" y="26" textAnchor="middle" fontSize="15" fontWeight="900" fill={m.stops[2]}>{tr.num(place)}</text>
    </svg>
  );
}

/** The first three, on a podium: second, first, third (first in the middle). */
export function Podium({ rows }: { rows: LeaderRow[] }) {
  const tr = useTr();
  const fans = new Map(getFans().map((f) => [f.id, f]));
  const top = rows.slice(0, 3);
  const order = [1, 0, 2].filter((i) => top[i]);
  return (
    <ol className="podium">
      {order.map((i) => {
        const r = top[i];
        const place = (i + 1) as 1 | 2 | 3;
        return (
          <li key={r.fanId} className={`podium-col place-${place}`}>
            <span className="podium-photo">
              <FanAvatar name={r.name} src={fans.get(r.fanId)?.avatar} size={place === 1 ? 76 : 62} />
            </span>
            <span className="podium-name" title={tr.fan(r.name)}>{tr.fan(r.name)}</span>
            <span className="podium-step">
              <Trophy place={place} size={place === 1 ? 50 : 42} />
              <b>{tr.num(r.points)}</b>
              <small>{tr("امتیاز")}</small>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** ?ok= / ?error= message after a form. */
export function Notice({ sp }: { sp: Record<string, string> }) {
  const tr = useTr();
  if (sp.error) return <p className="predict-notice is-error" role="alert">{tr(sp.error)}</p>;
  if (sp.ok) return <p className="predict-notice" role="status">{tr(sp.ok)}</p>;
  return null;
}

export function Leaders({ rows, me, limit, empty }: { rows: LeaderRow[]; me?: string; limit?: number; empty: string }) {
  const tr = useTr();
  const fans = new Map(getFans().map((f) => [f.id, f]));
  const shown = limit ? rows.slice(0, limit) : rows;
  const mine = me ? rows.findIndex((r) => r.fanId === me) : -1;
  if (!rows.length) return <p className="muted predict-empty">{empty}</p>;
  return (
    <ol className="leaders">
      {shown.map((r, i) => (
        <li key={r.fanId} className={r.fanId === me ? "is-me" : ""}>
          <span className={`leaders-rank${i < 3 ? ` top-${i + 1}` : ""}`}>{tr.num(i + 1)}</span>
          <span className="leaders-name"><FanAvatar name={r.name} src={fans.get(r.fanId)?.avatar} size={28} /> <span>{tr.fan(r.name)}</span></span>
          <span className="leaders-exact" title={tr("نتیجهٔ دقیق")}>{tr.rich("{0} دقیق", tr.num(r.exact))}</span>
          <strong className="leaders-pts">{tr.num(r.points)}</strong>
        </li>
      ))}
      {limit && mine >= limit && (
        <li className="is-me">
          <span className="leaders-rank">{tr.num(mine + 1)}</span>
          <span className="leaders-name"><FanAvatar name={rows[mine].name} src={fans.get(rows[mine].fanId)?.avatar} size={28} /> <span>{tr.fan(rows[mine].name)}</span></span>
          <span className="leaders-exact">{tr.rich("{0} دقیق", tr.num(rows[mine].exact))}</span>
          <strong className="leaders-pts">{tr.num(rows[mine].points)}</strong>
        </li>
      )}
    </ol>
  );
}

export function Rules() {
  const tr = useTr();
  return (
    <ul className="predict-rules">
      <li>{tr.rich("{0} نتیجهٔ دقیق", <b>{tr("۵ امتیاز")}</b>)}</li>
      <li>{tr.rich("{0} برنده (یا مساوی) و تفاضل گل درست", <b>{tr("۳ امتیاز")}</b>)}</li>
      <li>{tr.rich("{0} فقط برنده یا مساوی درست", <b>{tr("۲ امتیاز")}</b>)}</li>
      <li>{tr("پیش‌بینی هر بازی تا لحظهٔ شروع همان بازی باز است و تا آن موقع می‌توانید تغییرش دهید.")}</li>
      <li>{tr("در تساوی امتیاز، تعداد نتیجه‌های دقیق و بعد زودتر ثبت کردن تعیین‌کننده است.")}</li>
    </ul>
  );
}
