import { getTr } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { answerToday, fanStreak, markPopup, todayFor } from "@/lib/quiz";

// The daily quiz pop-up: "seen" when it opens (it isn't shown again today), "skip", or an answer.
export async function POST(req: Request) {
  const tr = await getTr();
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 403 });
  const fan = await currentFan();
  if (!fan || !isRegistered(fan)) return Response.json({ error: tr("اول وارد حساب هواداری شوید.") }, { status: 401 });
  let body: { ev?: string; choice?: number } = {};
  try {
    body = await req.json();
  } catch {
    /* handled below */
  }
  if (body.ev === "seen" || body.ev === "skip") {
    markPopup(fan.id, body.ev);
    return Response.json({ ok: true });
  }
  if (body.ev !== "answer") return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 400 });
  const res = answerToday(fan, Number(body.choice));
  if ("error" in res) return Response.json({ error: tr(res.error) }, { status: 400 });
  const q = todayFor(fan)!.q;
  return Response.json({ ok: res.answer.ok, right: q.answer, note: q.note && tr.x(q.note), points: res.points, streak: fanStreak(fan.id) });
}
