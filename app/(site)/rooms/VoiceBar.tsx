"use client";

import Link, { useSitePath, useTr } from "@/lib/i18n/client";
import { leaveRoom, setMic, useVoice } from "./live";
import { Bars } from "./art";
import { MicIcon } from "./MicIcon";
import { TimeWarning } from "./TimeLeft";

/** The room the fan is in, on every other page of the site: back to it, microphone, leave. */
export function VoiceBar() {
  const tr = useTr();
  const v = useVoice();
  const path = useSitePath();
  if (v.status !== "live" && v.status !== "again") return null;
  if (path === `/rooms/${v.id}/`) return <TimeWarning />;
  const me = v.people.find((p) => p.me);
  const talking = v.people.filter((p) => p.talking).map((p) => tr.fan(p.name));
  return (
    <>
    <TimeWarning />
    <aside className="vbar" aria-label={tr("اتاق صوتی")}>
      <Link href={`/rooms/${v.id}/`} className="vbar-main">
        <span className={`vbar-pic${talking.length ? " is-talking" : ""}`}><Bars /></span>
        <span>
          <strong>{v.title}</strong>
          <small>{v.status === "again" ? tr("در حال وصل شدن دوباره…") : v.poll && !v.poll.closed && v.choice < 0 ? tr("📊 نظرسنجی: {0}", v.poll.q) : talking.length ? tr("🎙 {0}", talking.join("، ")) : tr("{0} نفر در اتاق", tr.num(v.people.length))}</small>
        </span>
      </Link>
      {me && me.role !== "listener" && (
        <button type="button" className={`vbar-btn${me.mic ? " is-mic" : ""}`} aria-pressed={me.mic} aria-label={me.mic ? tr("بستن میکروفون") : tr("باز کردن میکروفون")} onClick={() => setMic(!me.mic)}>
          <MicIcon off={!me.mic} />
        </button>
      )}
      <button type="button" className="vbar-btn is-leave" onClick={() => leaveRoom()}>{tr("خروج از اتاق")}</button>
    </aside>
    </>
  );
}
