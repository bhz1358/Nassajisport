import { getPanelUser } from "@/lib/auth";
import { predictorCard, ratingCard, weekWinners } from "@/lib/award-cards";
import { getPolls } from "@/lib/ratings";
import { can } from "@/lib/roles";

export const dynamic = "force-dynamic";

/**
 * Award story cards for the panel (download / preview):
 *   ?type=predict&week=12[&i=0]   the week's best predictor (i-th on a tie)
 *   ?type=rating&key=<poll key>   the fans' player of the week
 */
export async function GET(req: Request) {
  const user = await getPanelUser();
  const url = new URL(req.url);
  const type = url.searchParams.get("type");
  if (!user || !can(user.role, type === "rating" ? "squad" : "users")) return new Response("Forbidden", { status: 403 });
  let img: Buffer | undefined;
  let name = "nassajisport-card.jpg";
  if (type === "predict") {
    const week = Number(url.searchParams.get("week"));
    const w = weekWinners(week)[Number(url.searchParams.get("i") ?? 0)];
    if (w) img = await predictorCard(week, w);
    name = `nassajisport-week${week}-top-predictor.jpg`;
  } else if (type === "rating") {
    const poll = getPolls().find((p) => p.key === url.searchParams.get("key"));
    if (poll) img = await ratingCard(poll);
    name = `nassajisport-${poll?.round ? `week${poll.round}-` : ""}fans-player.jpg`;
  }
  if (!img) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(img), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Disposition": `${url.searchParams.has("download") ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
