import { getTr } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { noticeRoomAsk } from "@/lib/fan-report-notice";
import { getPanelUser } from "@/lib/auth";
import { can } from "@/lib/roles";
import { inviteChoices, inviteOnOpen, inviteToRoom, type Inviter } from "@/lib/room-invites";
import { addSpoken, askToHost, describeRoom, endVoiceRoom, getVoice, hostState, joinVoiceRoom, lockRoom, muteSpeaker, openRoom, openVoiceRoom, raiseHand, reportVoice, sendOut, setSpeaker, voteSpeaker } from "@/lib/voice";
import { finishPoll, startPoll, votePoll } from "@/lib/voice-poll";
import { readChat, removeChat, voteChat, writeChat } from "@/lib/voice-chat";

/** Who may invite fans from inside a room: the admin, and its host if the admin allowed that fan to open rooms. */
async function inviter(room: string, fanId: string): Promise<Inviter | undefined> {
  const user = await getPanelUser();
  if (user && can(user.role, "users")) return "admin";
  if (openRoom(room)?.host === fanId && getVoice().hosts.includes(fanId)) return "host";
}

/** Voice rooms: { ev: "open", title, on: only for the invited } or { ev, id, who?, on?, text?, key? }. */
export async function POST(req: Request) {
  const tr = await getTr();
  const bad = () => Response.json({ error: tr("درخواست نامعتبر.") }, { status: 400 });
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 403 });
  const fan = await currentFan();
  if (!fan || !isRegistered(fan)) return Response.json({ error: tr("اول وارد حساب هواداری شوید.") }, { status: 401 });
  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  const s = (k: string) => (typeof body?.[k] === "string" ? (body[k] as string).replace(/\s+/g, " ").trim() : "");
  const id = s("id");
  const who = s("who");
  const on = body?.on === true;
  const run = async () => {
    switch (body?.ev) {
      case "open": {
        const res = openVoiceRoom(fan, s("title"), on, s("about"));
        if (res.error === undefined) inviteOnOpen(res.id);
        return res;
      }
      case "ask": {
        const first = hostState(fan.id) === "none";
        const res = askToHost(fan, s("text"));
        if (first && res.error === undefined) noticeRoomAsk(fan.id);
        return res;
      }
      case "join": return joinVoiceRoom(fan, id, s("key"), (await inviter(id, fan.id)) === "admin");
      case "about": return describeRoom(fan, id, s("about"), (await inviter(id, fan.id)) === "admin");
      case "poll": {
        const options = Array.isArray(body.options) ? body.options.slice(0, 20).map((o) => (typeof o === "string" ? o.replace(/\s+/g, " ").trim() : "")).filter(Boolean) : [];
        return startPoll({ fan, room: id, admin: (await inviter(id, fan.id)) === "admin" }, s("q"), options);
      }
      case "pollend": return finishPoll({ fan, room: id, admin: (await inviter(id, fan.id)) === "admin" }, s("poll"), on);
      case "choose": return votePoll(fan, id, s("poll"), typeof body.v === "number" ? body.v : -1);
      case "hand": return raiseHand(fan, id, on);
      case "speaker": return setSpeaker(fan, id, who, on);
      case "mute": return muteSpeaker(fan, id, who);
      case "out": return sendOut(fan, id, who);
      case "end": return endVoiceRoom(id, fan);
      case "fans":
      case "invite": {
        const room = openRoom(id);
        const by = await inviter(id, fan.id);
        if (!room) return { error: "این اتاق بسته شده است." };
        if (!by) return { error: "درخواست نامعتبر." };
        if (body.ev === "fans") return inviteChoices(room, by, s("q").slice(0, 40));
        const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === "string").slice(0, 500) : [];
        return { sent: inviteToRoom(room, body.all === true ? "all" : ids, by === "host", false) };
      }
      case "vote": return voteSpeaker(fan, id, who, body.v === 1 ? 1 : body.v === -1 ? -1 : 0);
      case "chat": return readChat(fan, id);
      case "say": return writeChat(fan, id, s("text"));
      case "sayvote": return voteChat(fan, id, s("line"), body.v === 1 ? 1 : body.v === -1 ? -1 : 0);
      case "unsay": return removeChat(fan, id, s("line"), (await inviter(id, fan.id)) === "admin");
      case "spoke": return addSpoken(fan, id, Number(body.s) || 0);
      case "lock":
        if (openRoom(id)?.host !== fan.id && (await inviter(id, fan.id)) !== "admin") return { error: "این کار فقط با مدیر اتاق است." };
        return lockRoom(id, on);
      case "report": return reportVoice(fan, id, who || undefined, s("text"));
    }
  };
  const res = await run();
  if (!res) return bad();
  return "error" in res && res.error !== undefined ? Response.json({ error: tr(res.error) }, { status: 400 }) : Response.json(res);
}
