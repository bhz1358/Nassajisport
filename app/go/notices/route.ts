import { getNotices, noticesAfter } from "@/lib/notices";

// The Android app asks here for new notifications (see lib/notices.ts).
export async function GET(req: Request) {
  const after = Number(new URL(req.url).searchParams.get("after") ?? -1);
  const res = noticesAfter(getNotices(), Number.isFinite(after) ? after : -1);
  return Response.json(res, { headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
