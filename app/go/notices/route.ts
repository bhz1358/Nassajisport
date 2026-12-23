import { countNotice, getNotices, noticesAfter } from "@/lib/notices";

// The Android app asks here for new notifications (see lib/notices.ts). Each message it
// gets is counted as delivered; its link goes through /go/notice/<id>/ to count opens.
export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get("after") ?? -1);
  const res = noticesAfter(getNotices(), Number.isFinite(after) ? after : -1);
  for (const n of res.notices) countNotice(n.id, "d");
  const notices = res.notices.map((n) => ({ ...n, url: `/go/notice/${n.id}/` }));
  return Response.json({ ...res, notices }, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
