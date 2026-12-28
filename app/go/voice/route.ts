import { getTr } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { noticeRoomAsk } from "@/lib/fan-report-notice";
import { inviteOnOpen } from "@/lib/room-invites";
import { askToHost, endVoiceRoom, hostState, joinVoiceRoom, muteSpeaker, openVoiceRoom, raiseHand, reportVoice, sendOut, setSpeaker } from "@/lib/voice";

/** Voice rooms: { ev: "open", title } or { ev, id, who?, on?, text? }. */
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
  const run = () => {
    switch (body?.ev) {
      case "open": {
        const res = openVoiceRoom(fan, s("title"));
        if (res.error === undefined) inviteOnOpen(res.id);
        return res;
      }
      case "ask": {
        const first = hostState(fan.id) === "none";
        const res = askToHost(fan, s("text"));
        if (first && res.error === undefined) noticeRoomAsk(fan.id);
        return res;
      }
      case "join": return joinVoiceRoom(fan, id);
      case "hand": return raiseHand(fan, id, on);
      case "speaker": return setSpeaker(fan, id, who, on);
      case "mute": return muteSpeaker(fan, id, who);
      case "out": return sendOut(fan, id, who);
      case "end": return endVoiceRoom(id, fan);
      case "report": return reportVoice(fan, id, who || undefined, s("text"));
    }
  };
  const res = await run();
  if (!res) return bad();
  return res.error !== undefined ? Response.json({ error: tr(res.error) }, { status: 400 }) : Response.json(res);
}
