import { getPanelUser } from "@/lib/auth";
import { saveVideoStream } from "@/lib/media";
import { can } from "@/lib/roles";

// Videos dropped into the post editor, any size: the file is the raw request body (name in the
// X-File-Name header) and is written to disk as it arrives. nginx lets this one address take
// bodies of any size (deploy/install.sh, snippets/nassaji-upload.conf).
export const maxDuration = 3600;

export async function POST(req: Request) {
  const user = await getPanelUser();
  if (!user || !(can(user.role, "posts") || can(user.role, "media"))) {
    return Response.json({ error: "برای بارگذاری باید وارد پنل شوید." }, { status: 401 });
  }
  // Only from the panel's own pages (a form on another site can't post here with the cookie).
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host && new URL(origin).host !== host) return Response.json({ error: "درخواست نامعتبر." }, { status: 403 });
  let name = "";
  try {
    name = decodeURIComponent(req.headers.get("x-file-name") ?? "");
  } catch {
    /* handled below */
  }
  if (!name || !req.body) return Response.json({ error: "فایلی دریافت نشد." }, { status: 400 });
  try {
    const url = await saveVideoStream(name, req.body);
    return Response.json({ url, kind: "video" });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
