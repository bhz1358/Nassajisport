import { headerUrl } from "@/lib/form";
import { countNotice, getNotices } from "@/lib/notices";

// A tapped notification: counted, then on to the page the message links to.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  const n = getNotices().find((x) => x.id === id);
  if (n) countNotice(n.id, "o");
  return new Response(null, { status: 302, headers: { Location: headerUrl(n?.url || "/?source=notice"), "Cache-Control": "no-store", "X-Robots-Tag": "noindex" } });
}
