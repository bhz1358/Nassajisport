import { countAppEvent, seenOnline, type AppKind } from "@/lib/app-stats";

// The app tells the site when it is opened (and the browser when the web app is
// installed), and every open page says it is still open once a minute ("ping"), so the
// panel can count installs, use and who is online. Sent with navigator.sendBeacon.
export async function POST(req: Request) {
  const body = (await req.text()).slice(0, 300);
  let msg: { id?: unknown; kind?: unknown; ev?: unknown };
  try {
    msg = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const { id, kind, ev } = msg;
  const ua = req.headers.get("user-agent") ?? "";
  const okKind = kind === "pwa" || kind === "web" || (kind === "android" && ua.includes("NassajiSportApp"));
  if (typeof id !== "string" || !/^[a-f0-9]{32}$/.test(id) || !okKind || (ev !== "open" && ev !== "install" && ev !== "ping"))
    return new Response(null, { status: 400 });
  if (ev === "ping") {
    seenOnline(id, kind as AppKind | "web");
    return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  }
  if (kind === "web") return new Response(null, { status: 400 });
  seenOnline(id, kind as AppKind);
  if (ev === "install" && kind !== "pwa") return new Response(null, { status: 400 });
  countAppEvent({ type: ev, id, kind: kind as AppKind });
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
