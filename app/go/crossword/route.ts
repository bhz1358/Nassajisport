import { getTr } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { playCrossword, puzzleOf, startCrossword } from "@/lib/crossword";
import { crosswordView } from "@/lib/crossword-view";

/** The weekly crossword: { ev: "start" } or { ev: "save" | "check" | "end", letters }. */
export async function POST(req: Request) {
  const tr = await getTr();
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 403 });
  const fan = await currentFan();
  if (!fan || !isRegistered(fan)) return Response.json({ error: tr("اول وارد حساب هواداری شوید.") }, { status: 401 });
  let body: { ev?: string; letters?: unknown } | null = null;
  try {
    body = await req.json();
  } catch {
    /* refused below */
  }
  const ev = body?.ev;
  if (ev !== "start" && ev !== "save" && ev !== "check" && ev !== "end") return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 400 });
  if (ev === "start") {
    const a = startCrossword(fan.id);
    return "error" in a ? Response.json({ error: tr(a.error) }, { status: 400 }) : Response.json(crosswordView(a, puzzleOf()));
  }
  const res = playCrossword(fan.id, ev, body?.letters);
  if ("error" in res) return Response.json({ error: tr(res.error) }, { status: 400 });
  return Response.json({ ...crosswordView(res.attempt, puzzleOf()), wrong: res.wrong });
}
