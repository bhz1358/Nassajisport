import { getTr } from "@/lib/i18n/server";
import { currentFan, isRegistered } from "@/lib/fans";
import { penaltyRound, takeShot } from "@/lib/penalty";
import { penaltyStats } from "@/lib/penalty-rules";

/** A signed-in fan's only shot: { zone } → where the keeper went and the result. */
export async function POST(req: Request) {
  const tr = await getTr();
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: tr("درخواست نامعتبر.") }, { status: 403 });
  const fan = await currentFan();
  if (!fan || !isRegistered(fan)) return Response.json({ error: tr("اول وارد حساب هواداری شوید.") }, { status: 401 });
  let body: { zone?: unknown } | null = null;
  try {
    body = await req.json();
  } catch {
    /* refused below */
  }
  const res = takeShot(fan.id, body?.zone);
  if ("error" in res) return Response.json({ error: tr(res.error) }, { status: 400 });
  const { zone, keeper, result } = res.shot;
  return Response.json({ zone, keeper, result, again: res.again, stats: penaltyStats(penaltyRound().shots) });
}
