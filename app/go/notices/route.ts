import { takeAppReminder } from "@/lib/app-reminders";
import { matchOn } from "@/lib/goal-notices";
import { currentFan } from "@/lib/fans";
import { countNotice, getNotices, noticesAfter } from "@/lib/notices";

// The Android app asks here for new notifications (see lib/notices.ts).
// (During a Nassaji match `next` asks it to come back in two minutes instead of 15.) Each message it
// gets is counted as delivered; its link goes through /go/notice/<id>/ to count opens.
export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get("after") ?? -1);
  const res = noticesAfter(getNotices(), Number.isFinite(after) ? after : -1);
  for (const n of res.notices) countNotice(n.id, "d");
  const notices: { id: number; title: string; body: string; url: string }[] = res.notices.map((n) => ({ ...n, url: `/go/notice/${n.id}/` }));
  // The app sends the signed-in fan's cookie (1.2+): their contest reminder, if one is due.
  if (after >= 0) {
    const fan = await currentFan();
    const r = fan && takeAppReminder(fan);
    if (r) notices.push(r);
  }
  return Response.json({ ...res, notices, ...(matchOn() ? { next: 120 } : {}) }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
