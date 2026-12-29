"use client";

import Link, { useSiteRouter, useTr } from "@/lib/i18n/client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { FanAvatar } from "../../predict/FanAvatar";
import { joinRoom, leaveRoom, playSound, setMic, useVoice, vote, voicePost, type Person } from "../live";
import { MicIcon } from "../MicIcon";
import { Bars, Crown, Headset, ToolIcon } from "../art";
import { Chat } from "./Chat";
import { Poll, PollSheet } from "./Poll";
import { MAX_ABOUT } from "@/lib/voice-limits";
import { Clock } from "./Clock";
import { InviteSheet } from "./InviteSheet";
import { TimeLeft } from "../TimeLeft";
import { Sheet, Tool } from "./Sheet";

type Props = { id: string; title: string; /** What will be talked about. */ about: string; host: string; mine: boolean; /** May invite fans by name or all of them. */ invites: boolean; /** May remove lines of the chat. */ cleans: boolean; count: number; /** Only invited fans may come in. */ locked: boolean; /** The secret of the invitation link, for the host and the admin. */ linkKey?: string; /** The one this fan came with. */ myKey?: string; /** This fan isn't invited. */ shut: boolean; login?: { href: string; label: string; text: string } };

export function RoomView({ id, title, about: firstAbout, host, mine, invites, cleans, count, locked, linkKey, myKey, shut, login }: Props) {
  const tr = useTr();
  const router = useSiteRouter();
  const v = useVoice();
  const url = tr.href("/go/voice/");
  const here = v.id === id;
  const inside = here && (v.status === "live" || v.status === "again");
  const [msg, setMsg] = useState("");
  const [picked, setPicked] = useState<string>();
  const [reporting, setReporting] = useState<{ who?: string } | undefined>();
  const [inviting, setInviting] = useState(false);
  const [writing, setWriting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [pollSeen, setPollSeen] = useState(false);
  const poll = useRef<HTMLElement>(null);
  const about = (here ? v.about : undefined) ?? firstAbout;
  const me = v.people.find((p) => p.me);
  const role = me?.role ?? "listener";
  const wasRole = useRef(role);
  const queue = useRef<HTMLDivElement>(null);
  const chat = useRef<HTMLElement>(null);
  const [seen, setSeen] = useState(0);
  const unread = v.chat.filter((l) => l.at > seen && l.by !== me?.id).length;
  const scene = useRef<HTMLElement>(null);

  // On a phone the speakers come right under the site's header as the fan walks in (once they are drawn).
  useEffect(() => {
    if (!inside || !matchMedia("(max-width: 720px)").matches) return;
    const t = setTimeout(() => scene.current?.scrollIntoView({ block: "start", behavior: "instant" }), 300);
    return () => clearTimeout(t);
  }, [inside]);

  // A message makes the bar below taller, over the speakers: it goes away by itself.
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 6000);
    return () => clearTimeout(t);
  }, [msg]);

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

  if (!inside)
    return (
      <div className="vdoor">
        {here && v.note && <p className="vnote" role="status">{tr(v.note)}</p>}
        {locked && <span className="vlock-tag"><ToolIcon name="lock" size={14} /> {tr("فقط با دعوت")}</span>}
        {about && <blockquote className="vabout"><b><ToolIcon name="chat" size={18} /> {tr("موضوع بحث")}</b><p>{about}</p></blockquote>}
        <p>{tr("مدیر: {0}", host)} · {tr("{0} نفر در اتاق", tr.num(count))}</p>
        {login ? (
          <>
            <p>{login.text}</p>
            <Link href={login.href} className="btn btn-gold">{login.label}</Link>
          </>
        ) : shut ? (
          <p className="vempty">{tr("این اتاق فقط برای دعوت‌شده‌هاست. لینک دعوت را از مدیر اتاق بگیرید.")}</p>
        ) : (
          <>
            <p className="muted">{mine ? tr("شما مدیر این اتاق هستید.") : tr("با میکروفون بسته وارد می‌شوید و کسی صدای شما را نمی‌شنود.")}</p>
            <button type="button" className="btn btn-gold" disabled={v.status === "joining"} onClick={() => joinRoom(url, id, myKey)}>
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
  const badge = (p: Person) => p.role === "host" && <i className="vface-host" title={tr("مدیر اتاق")}><Crown /></i>;
  /** On the stage: a headset and moving bars while talking, a red closed microphone when muted. */
  const speaker = (p: Person) => (
    <li key={p.id}>
      <button type="button" className={`vface vspeaker${p.talking ? " is-talking" : ""}${p.mic ? "" : " is-mute"}`} style={{ "--level": p.level } as CSSProperties} onClick={() => setPicked(p.me ? undefined : p.id)} aria-disabled={p.me}>
        <span className="vturn" role="timer" aria-label={tr("زمان این صحبت")}>{p.turn.since > 0 && <b key={p.turn.since}><Clock turn={p.turn} /></b>}</span>
        <span className="vface-pic"><FanAvatar name={p.name} src={p.avatar} size={76} /><Headset />{badge(p)}</span>
        <span className="vface-name">{p.me ? tr("شما") : tr.fan(p.name)}</span>
        <span className="vface-mic"><MicIcon off={!p.mic} size={18} />{p.mic ? <><Bars /><span className="sr-only">{tr("میکروفون باز است")}</span></> : tr("بی‌صدا")}</span>
        <span className="vtotal"><span>{tr("مجموع صحبت")}</span> <Clock turn={p.turn} all /></span>
      </button>
      <div className="vvote" role="group" aria-label={tr("رأی به {0}", p.me ? tr("شما") : tr.fan(p.name))}>
        {([[1, "موافقم", p.up], [-1, "مخالفم", p.down]] as const).map(([w, label, n]) => (
          <button key={w} type="button" className={w > 0 ? "is-up" : "is-down"} disabled={p.me} aria-pressed={v.votes[p.id] === w} aria-label={`${tr(label)}: ${tr.num(n)}`} title={tr(label)} onClick={async () => setMsg((await vote(p.id, w)) ?? "")}>
            <ToolIcon name="like" size={18} /><b>{tr.num(n)}</b>
          </button>
        ))}
        {p.up + p.down > 0 && <i aria-hidden="true"><i style={{ width: `${(100 * p.up) / (p.up + p.down)}%` }} /></i>}
      </div>
    </li>
  );
  const listener = (p: Person) => (
    <li key={p.id}>
      <button type="button" className="vface" onClick={() => setPicked(p.me ? undefined : p.id)} aria-disabled={p.me}>
        <span className="vface-pic"><FanAvatar name={p.name} src={p.avatar} size={56} />{p.hand > 0 && <i className="vface-hand" role="img" aria-label={tr("دست بلند کرده")}>✋</i>}</span>
        <span className="vface-name">{p.me ? tr("شما") : tr.fan(p.name)}</span>
      </button>
    </li>
  );
  const toQueue = () => (queue.current ? queue.current.scrollIntoView({ block: "center", behavior: "smooth" }) : setMsg("هنوز کسی دست بلند نکرده است."));
  const toPoll = () => poll.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  const pick = (body: object) => (setPicked(undefined), act(body));

  return (
    <div className="vlive">
      {v.status === "again" && <p className="vnote" role="status">{tr("در حال وصل شدن دوباره…")}</p>}
      {v.silent && <button type="button" className="btn btn-gold" onClick={playSound}>{tr("🔊 برای شنیدن صدا بزنید")}</button>}
      <section className="vscene" ref={scene}>
        <h2 className="vhead"><MicIcon size={18} /> {tr("سخنران‌ها")}<TimeLeft /><span className="vlive-tag">{tr("زنده")}</span></h2>
        {about && <details className="vtopic"><summary><b>{tr("موضوع بحث")}:</b> <span>{about}</span></summary></details>}
        <ul className="vstage">{stage.map(speaker)}</ul>
        {mine && v.people.length > 1 && <p className="vtip">{tr("برای نوبت دادن، بی‌صدا کردن یا بیرون کردن، روی هر نفر بزنید.")}</p>}
      </section>

      {v.poll && <Poll key={v.poll.id} poll={v.poll} mine={v.choice} runs={cleans} box={poll} act={act} onError={setMsg} onAgain={() => (setMsg(""), setAsking(true))} onSight={setPollSeen} />}

      {mine && hands.length > 0 && (
        <div className="vhands" ref={queue}>
          <h2 className="vhead">{tr("✋ منتظر نوبت ({0})", tr.num(hands.length))}</h2>
          <ul>
            {hands.map((p) => (
              <li key={p.id}>
                <FanAvatar name={p.name} src={p.avatar} size={48} />
                <span>{tr.fan(p.name)}</span>
                <button type="button" className="btn btn-gold" onClick={() => act({ ev: "speaker", who: p.id, on: true })}><MicIcon size={20} /> {tr("نوبت بده")}</button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Chat url={url} id={id} me={me?.id} lines={v.chat} votes={v.chatVotes} box={chat} cleans={cleans} onPerson={setPicked} onSeen={setSeen} />

      <section className="vpanel">
        {mine && <h2 className="vhead"><Crown size={18} /> {tr("ابزار مدیر اتاق")}</h2>}
        <div className="vtools vmore">
            {(mine || invites || !locked) && <Tool icon="invite" tone="good" label={tr("دعوت از هواداران")} onClick={() => setInviting(true)} />}
            {cleans && <Tool icon="edit" label={tr("شرح موضوع بحث")} onClick={() => (setMsg(""), setWriting(true))} />}
            {cleans && <Tool icon="poll" tone="warn" label={tr("نظرسنجی")} onClick={() => (v.poll && !v.poll.closed ? toPoll() : (setMsg(""), setAsking(true)))} />}
            {mine && <Tool icon="hand" tone="warn" label={tr("منتظر نوبت")} badge={hands.length ? tr.num(hands.length) : undefined} onClick={toQueue} />}
            {role === "speaker" && <Tool icon="listen" label={tr("برگشت به شنونده‌ها")} onClick={() => me && act({ ev: "speaker", who: me.id, on: false })} />}
            <Tool icon="report" label={tr("گزارش اتاق")} onClick={() => (setMsg(""), setReporting({}))} />
            {mine && <Tool icon="power" tone="bad" label={tr("بستن اتاق برای همه")} onClick={() => confirm(tr("اتاق برای همه بسته شود؟")) && act({ ev: "end" })} />}
          </div>
      </section>

      <h2 className="vhead"><ToolIcon name="listen" size={18} /> {tr("شنونده‌ها ({0})", tr.num(crowd.length))}</h2>
      {crowd.length ? <ul className="vcrowd">{crowd.map(listener)}</ul> : <p className="muted">{tr("هنوز شنونده‌ای نیست؛ لینک اتاق را برای دوستانتان بفرستید.")}</p>}

      {who && (
        <Sheet label={tr.fan(who.name)} onClose={() => setPicked(undefined)}>
          <div className="vsheet-who">
            <FanAvatar name={who.name} src={who.avatar} size={64} />
            <div>
              <strong>{tr.fan(who.name)}</strong>
              <small>{who.role === "host" ? tr("مدیر اتاق") : who.role === "listener" ? tr("شنونده") : who.mic ? tr("میکروفون باز است") : tr("میکروفون بسته است")}</small>
            </div>
          </div>
          <div className="vtools">
            {mine && who.role === "listener" && <Tool icon={<MicIcon size={28} />} tone="good" label={tr("نوبت بده")} onClick={() => pick({ ev: "speaker", who: who.id, on: true })} />}
            {mine && who.role === "speaker" && who.mic && <Tool icon={<MicIcon off size={28} />} tone="warn" label={tr("بستن میکروفون")} onClick={() => pick({ ev: "mute", who: who.id })} />}
            {mine && who.role === "speaker" && <Tool icon="listen" label={tr("برگشت به شنونده‌ها")} onClick={() => pick({ ev: "speaker", who: who.id, on: false })} />}
            {mine && who.role !== "host" && (
              <Tool icon="kick" tone="bad" label={tr("بیرون کردن")} onClick={() => confirm(tr("{0} از اتاق بیرون شود؟ دیگر نمی‌تواند به این اتاق برگردد.", tr.fan(who.name))) && pick({ ev: "out", who: who.id })} />
            )}
            <Tool icon="report" label={tr("گزارش")} onClick={() => (setMsg(""), setReporting({ who: who.id }), setPicked(undefined))} />
            <Tool icon="close" label={tr("بستن")} onClick={() => setPicked(undefined)} />
          </div>
        </Sheet>
      )}

      {writing && (
        <Sheet label={tr("شرح موضوع بحث")} onClose={() => setWriting(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (await act({ ev: "about", about: String(new FormData(e.currentTarget).get("about") ?? "") })) setWriting(false);
            }}
          >
            <label>
              <strong>{tr("شرح موضوع بحث")}</strong>
              <textarea name="about" rows={4} maxLength={MAX_ABOUT} defaultValue={about} autoFocus />
            </label>
            {msg && <p className="vnote" role="alert">{tr(msg)}</p>}
            <div className="vsheet-row">
              <button className="btn btn-gold">{tr("ذخیره")}</button>
              <button type="button" className="btn btn-line" onClick={() => setWriting(false)}>{tr("انصراف")}</button>
            </div>
          </form>
        </Sheet>
      )}

      {asking && <PollSheet msg={msg} act={act} onClose={() => setAsking(false)} />}

      {reporting && (
        <Sheet label={tr("گزارش")} onClose={() => setReporting(undefined)}>
          <form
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
              <textarea name="text" rows={3} maxLength={300} minLength={3} required autoFocus />
            </label>
            {msg && <p className="vnote" role="alert">{tr(msg)}</p>}
            <div className="vsheet-row">
              <button className="btn btn-gold">{tr("فرستادن گزارش")}</button>
              <button type="button" className="btn btn-line" onClick={() => setReporting(undefined)}>{tr("انصراف")}</button>
            </div>
          </form>
        </Sheet>
      )}

      {inviting && <InviteSheet url={url} id={id} title={title} byName={invites} rules={mine || invites} locked={locked} linkKey={linkKey} onClose={() => setInviting(false)} />}

      <div className="vdock">
        {msg && !asking && <p className="vnote" role="status">{tr(msg)}</p>}
        {!msg && v.poll && !v.poll.closed && v.choice < 0 && !pollSeen && (
          <button type="button" className="vpoll-call" onClick={toPoll}><ToolIcon name="poll" size={20} /><span>{v.poll.q}</span><b>{tr("رأی بدهید")}</b></button>
        )}
        <div className="vdock-main">
          {role !== "listener" ? (
            <button type="button" className={`vmic${me?.mic ? " is-on" : " is-off"}${me?.talking ? " is-talking" : ""}`} aria-pressed={!!me?.mic} onClick={async () => setMsg((await setMic(!me?.mic)) ?? "")}>
              <span className="vmic-pic"><MicIcon off={!me?.mic} size={30} /></span>
              <span>{me?.mic ? tr("میکروفون باز است") : tr("میکروفون بسته است")}</span>
              {me?.mic && <Bars />}
            </button>
          ) : (
            <button type="button" className={`vmic is-hand${me?.hand ? " is-on" : ""}`} aria-pressed={!!me?.hand} onClick={() => act({ ev: "hand", on: !me?.hand })}>
              <span className="vmic-pic"><ToolIcon name="hand" size={30} /></span>
              <span>{me?.hand ? tr("پایین آوردن دست") : tr("می‌خواهم حرف بزنم")}</span>
            </button>
          )}
          {mine && hands.length > 0 && <button type="button" className="vwait vhandup" onClick={toQueue} aria-label={tr("✋ منتظر نوبت ({0})", tr.num(hands.length))}>✋<b>{tr.num(hands.length)}</b></button>}
          <button type="button" className="vwait vtalk" onClick={() => chat.current?.scrollIntoView({ block: "end", behavior: "smooth" })} aria-label={tr("گفتگوی نوشتاری")}><ToolIcon name="chat" size={28} />{unread > 0 && <b>{tr.num(unread)}</b>}</button>
          <button type="button" className="vexit" onClick={() => leaveRoom()}><ToolIcon name="leave" size={26} /><span>{tr("خروج از اتاق")}</span></button>
        </div>
      </div>
    </div>
  );
}
