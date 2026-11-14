// Story-size (1080×1920) award pictures:
// - the week's best predictor: their photo, points, exact results, and every prediction of the
//   week next to the real result with the points it earned;
// - the fans' player of the week (from the 1–10 ratings): the player's photo, average and votes,
//   with the runners-up.
// Drawn like the match story card (lib/story-card.ts): sharp, Vazirmatn through Pango.

import fs from "node:fs";
import { logoPath } from "./cover.ts";
import { getFans, type Fan } from "./fans";
import { faNum } from "./format";
import { getLeague } from "./league";
import { resolveUpload } from "./media";
import { fixtureKey, leaderboard, pointsFor } from "./predict-score.ts";
import { getPredictions, weekFixtures } from "./predictions";
import { faScore } from "./ratings-calc.ts";
import { photoOf, pollBest, pollResults, type Poll } from "./ratings";
import { getSettings, logoUrl } from "./settings";
import { UPLOADS_DIR } from "./store";
import { footerLine, H, text, W, type Layer, type Sharp } from "./story-card";

const GOLD = "#e6b450";

function background(accent: string): Buffer {
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><defs>
      <linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a0a12"/><stop offset="0.5" stop-color="#16080b"/><stop offset="1" stop-color="#07070a"/></linearGradient>
      <radialGradient id="glow" cx="50%" cy="30%" r="55%"><stop offset="0" stop-color="${accent}" stop-opacity="0.38"/><stop offset="1" stop-color="${accent}" stop-opacity="0"/></radialGradient>
    </defs><rect width="${W}" height="${H}" fill="url(#b)"/><rect width="${W}" height="${H}" fill="url(#glow)"/>
    <g stroke="${GOLD}" stroke-opacity="0.18" stroke-width="2">${Array.from({ length: 14 }, (_, i) => `<line x1="${-200 + i * 110}" y1="0" x2="${200 + i * 110}" y2="420"/>`).join("")}</g>
    <path d="M0 1700 C 360 1630 720 1780 1080 1680" stroke="${GOLD}" stroke-opacity="0.35" stroke-width="3" fill="none"/></svg>`,
  );
}

const fileOf = (url?: string) => {
  if (!url) return undefined;
  const f = url.startsWith("/uploads/") ? resolveUpload(url) : logoPath(url, UPLOADS_DIR);
  return f && fs.existsSync(f) ? f : undefined;
};

/** A round photo with a gold ring; the first letter on red when there is no photo. */
async function roundPhoto(sharp: Sharp, url: string | undefined, name: string, size: number): Promise<Buffer> {
  const ring = 10;
  const inner = size - ring * 2;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}"><circle cx="${inner / 2}" cy="${inner / 2}" r="${inner / 2}" fill="#fff"/></svg>`);
  let face: Buffer;
  const file = fileOf(url);
  if (file) {
    face = await sharp(fs.readFileSync(file)).resize(inner, inner, { fit: "cover", position: "attention" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  } else {
    const letter = [...name.replace(/^هوادار\s*/, "").trim()][0];
    const disc = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${inner}" height="${inner}"><circle cx="${inner / 2}" cy="${inner / 2}" r="${inner / 2}" fill="#7a1420"/></svg>`);
    const t = letter && /\p{L}/u.test(letter) ? await text(sharp, letter, Math.round(inner * 0.45), "#ffffff", "Black", inner) : await text(sharp, "★", Math.round(inner * 0.4), GOLD, "Black", inner);
    face = await sharp(disc).composite([{ input: t.input, top: Math.round((inner - t.h) / 2), left: Math.round((inner - t.w) / 2) }]).png().toBuffer();
  }
  const frame = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff2c4"/><stop offset="0.5" stop-color="${GOLD}"/><stop offset="1" stop-color="#8a5a12"/></linearGradient></defs><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2 - 1}" fill="url(#g)"/></svg>`,
  );
  return sharp(frame).composite([{ input: face, top: ring, left: ring }]).png().toBuffer();
}

/** The site logo and name at the top of a card; returns where the next thing can start. */
async function header(sharp: Sharp, layers: Layer[], title: string, subtitle: string): Promise<number> {
  const settings = getSettings();
  const center = (t: { input: Buffer; w: number }, top: number) => layers.push({ input: t.input, top: Math.round(top), left: Math.round(W / 2 - t.w / 2) });
  try {
    const logo = await sharp(fs.readFileSync(logoPath(logoUrl(settings), UPLOADS_DIR))).resize(120, 120, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    layers.push({ input: logo, top: 70, left: (W - 120) / 2 });
  } catch {
    /* no logo */
  }
  center(await text(sharp, settings.title || "نساجی اسپرت", 40, "#ffffff", "Black"), 200);
  const t = await text(sharp, title, 62, GOLD, "Black");
  center(t, 280);
  const s = await text(sharp, subtitle, 34, "#e8e2d6", "Medium");
  center(s, 290 + t.h + 10);
  return 290 + t.h + 10 + s.h;
}

// ---------------------------------------------------------------- best predictor of the week

export type WeekWinner = { fan: Fan; points: number; exact: number; played: number };

/** The fans with the most points in a finished week (all of them on a tie); none if nobody scored. */
export function weekWinners(week: number): WeekWinner[] {
  const fans = getFans();
  const fixtures = weekFixtures(week);
  const keys = new Set(fixtures.map(fixtureKey));
  const rows = leaderboard(getPredictions().filter((p) => keys.has(p.key)), fixtures, fans);
  const top = rows[0];
  if (!top || top.points <= 0) return [];
  return rows
    .filter((r) => r.points === top.points && r.exact === top.exact)
    .map((r) => ({ fan: fans.find((f) => f.id === r.fanId)!, points: r.points, exact: r.exact, played: r.played }))
    .filter((w) => w.fan && !w.fan.blocked);
}

export async function predictorCard(week: number, w: WeekWinner): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  const league = getLeague();
  const layers: Layer[] = [];
  const at = (t: { input: Buffer; w: number }, top: number, cx: number) => layers.push({ input: t.input, top: Math.round(top), left: Math.round(cx - t.w / 2) });

  let y = await header(sharp, layers, "🏆 برترین پیش‌بینی‌کنندهٔ هفته", `${league.competition || "لیگ برتر"} – هفتهٔ ${faNum(week)}`);

  // Photo, name, points.
  y += 40;
  const size = 250;
  layers.push({ input: await roundPhoto(sharp, w.fan.avatar, w.fan.name, size), top: y, left: (W - size) / 2 });
  y += size + 18;
  const name = await text(sharp, w.fan.name, 58, "#ffffff", "Black", W - 160);
  at(name, y, W / 2);
  y += name.h + 12;
  const pts = await text(sharp, `${faNum(w.points)} امتیاز، ${faNum(w.exact)} نتیجهٔ دقیق`, 40, GOLD, "Bold");
  at(pts, y, W / 2);
  y += pts.h + 34;

  // Every prediction of the week next to the real result.
  const mine = new Map(getPredictions().filter((p) => p.fanId === w.fan.id).map((p) => [p.key, p]));
  const rows = weekFixtures(week).filter((f) => mine.has(fixtureKey(f)) && f.status === "finished").slice(0, 9);
  const rowH = Math.min(130, Math.floor((1690 - y) / Math.max(rows.length, 1)));
  const legend = await text(sharp, "عدد طلایی: پیش‌بینی   |   عدد کوچک: نتیجهٔ بازی", 26, "#bdb5a6", "Regular");
  at(legend, y - 6, W / 2);
  y += legend.h + 6;
  const panel: string[] = [];
  const homeX = W - 270;
  const awayX = 270;
  const cx = W / 2;
  for (const [i, f] of rows.entries()) {
    const p = mine.get(fixtureKey(f))!;
    const got = pointsFor(p, f) ?? 0;
    const top = y + i * rowH;
    panel.push(`<rect x="60" y="${top + 4}" width="${W - 120}" height="${rowH - 10}" rx="22" fill="#ffffff" fill-opacity="${i % 2 ? 0.05 : 0.08}"/>`);
    const hn = await text(sharp, f.home, 30, "#ffffff", "Bold", 330);
    const an = await text(sharp, f.away, 30, "#ffffff", "Bold", 330);
    at(hn, top + rowH / 2 - hn.h / 2 - 2, homeX);
    at(an, top + rowH / 2 - an.h / 2 - 2, awayX);
    // Predicted (gold, big) on the row's upper half, the real result (small, grey) under it;
    // home on the right like the teams, the points earned in a pill between.
    const big = Math.round(rowH * 0.34);
    const small = Math.round(rowH * 0.19);
    const ph = await text(sharp, faNum(p.home), big, GOLD, "Black", 90);
    const pa = await text(sharp, faNum(p.away), big, GOLD, "Black", 90);
    const rh = await text(sharp, faNum(f.homeScore!), small, "#b9b1a5", "Bold", 90);
    const ra = await text(sharp, faNum(f.awayScore!), small, "#b9b1a5", "Bold", 90);
    const upper = top + rowH * 0.38;
    const lower = top + rowH * 0.78;
    at(ph, upper - ph.h / 2, cx + 66);
    at(pa, upper - pa.h / 2, cx - 66);
    at(rh, lower - rh.h / 2, cx + 66);
    at(ra, lower - ra.h / 2, cx - 66);
    const color = got >= 5 ? GOLD : got > 0 ? "#3fbf7f" : "#5b5560";
    panel.push(`<rect x="${cx - 36}" y="${upper - 21}" width="72" height="42" rx="21" fill="${color}"/>`);
    const pt = await text(sharp, `+${faNum(got)}`, 26, got > 0 ? "#1b1205" : "#e8e2d6", "Black", 72);
    at(pt, upper - pt.h / 2, cx);
  }
  const panelSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">${panel.join("")}</svg>`);

  at(await text(sharp, "شما هم در مسابقهٔ پیش‌بینی نساجی اسپرت شرکت کنید", 32, GOLD, "Medium"), 1720, W / 2);
  at(await text(sharp, footerLine(), 34, "#ffffff", "Bold"), 1800, W / 2);
  return sharp(background("#c9952e"))
    .composite([{ input: panelSvg, top: 0, left: 0 }, ...layers])
    .jpeg({ quality: 90, mozjpeg: true })
    .toBuffer();
}

// ---------------------------------------------------------------- fans' player of the week

export async function ratingCard(poll: Poll): Promise<Buffer | undefined> {
  const best = pollBest(poll);
  if (!best) return undefined;
  const sharp = (await import("sharp")).default;
  const layers: Layer[] = [];
  const at = (t: { input: Buffer; w: number }, top: number, cx: number) => layers.push({ input: t.input, top: Math.round(top), left: Math.round(cx - t.w / 2) });

  let y = await header(sharp, layers, "⭐ بازیکن برتر هفته", `به انتخاب هواداران${poll.round ? ` – هفتهٔ ${faNum(poll.round)}` : ""}`);
  y += 30;

  // The player's photo (the site's uniform player look), large, with rounded corners.
  const pw = 600;
  const ph = 750;
  const file = fileOf(photoOf(best));
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="40" fill="#fff"/></svg>`);
  let photo: Buffer;
  if (file) {
    photo = await sharp(fs.readFileSync(file)).resize(pw, ph, { fit: "cover", position: "top" }).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  } else {
    const box = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="40" fill="#5a0f18"/></svg>`);
    const n = await text(sharp, best.number ? faNum(best.number) : "★", 260, GOLD, "Black", pw);
    photo = await sharp(box).composite([{ input: n.input, top: Math.round((ph - n.h) / 2), left: Math.round((pw - n.w) / 2) }]).png().toBuffer();
  }
  const frame = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pw + 16}" height="${ph + 16}"><rect width="${pw + 16}" height="${ph + 16}" rx="46" fill="${GOLD}"/></svg>`);
  layers.push({ input: await sharp(frame).composite([{ input: photo, top: 8, left: 8 }]).png().toBuffer(), top: y, left: (W - pw - 16) / 2 });
  // The average on a gold badge over the photo's corner.
  const badge = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="210" height="210"><circle cx="105" cy="105" r="100" fill="#1a1208" stroke="${GOLD}" stroke-width="8"/></svg>`);
  const avg = await text(sharp, faScore(best.avg), 74, GOLD, "Black", 200);
  const of = await text(sharp, "از ۱۰", 26, "#e8e2d6", "Medium", 200);
  const badgeImg = await sharp(badge)
    .composite([
      { input: avg.input, top: Math.round(105 - avg.h / 2 - 14), left: Math.round(105 - avg.w / 2) },
      { input: of.input, top: Math.round(105 + avg.h / 2 - 16), left: Math.round(105 - of.w / 2) },
    ])
    .png()
    .toBuffer();
  layers.push({ input: badgeImg, top: y + ph - 150, left: (W - pw) / 2 - 60 });
  y += ph + 16 + 24;

  const name = await text(sharp, best.name, 64, "#ffffff", "Black", W - 140);
  at(name, y, W / 2);
  y += name.h + 6;
  const sub = await text(sharp, `${best.number ? `شمارهٔ ${faNum(best.number)}، ` : ""}${faNum(best.count)} هوادار نمره دادند`, 34, "#d8d1c4", "Medium");
  at(sub, y, W / 2);
  y += sub.h + 20;
  at(await text(sharp, poll.score ?? poll.match, 34, GOLD, "Bold"), y, W / 2);
  y += 70;

  // Runners-up.
  const others = pollResults(poll)
    .filter((r) => r.role === "player" && r.count > 0 && r.id !== best.id)
    .slice(0, 2);
  for (const [i, r] of others.entries()) {
    const line = await text(sharp, `${i === 0 ? "🥈" : "🥉"} ${r.name}: ${faScore(r.avg)}`, 36, "#e8e2d6", "Bold");
    at(line, y, W / 2);
    y += line.h + 10;
  }

  at(await text(sharp, footerLine(), 34, "#ffffff", "Bold"), 1810, W / 2);
  return sharp(background("#c81e32")).composite(layers).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
}
