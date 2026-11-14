// Sends the award story cards (lib/award-cards.ts):
// - the week's best predictor gets theirs in the messenger they signed up with (Bale or Telegram),
//   and the admins (the backup chats in Bale) get a copy to post;
// - the fans' player of the week goes to the admins once the rating has closed.
// Each card goes out once (store "awards-sent").

import { predictorCard, ratingCard, weekWinners } from "./award-cards";
import { backupState } from "./backup";
import { hasBaleToken, sendBalePhoto, siteUrl } from "./bale-login";
import { fanReach } from "./fans";
import { faNum } from "./format";
import { faScore } from "./ratings-calc.ts";
import { getPolls, isOpenPoll, pollBest } from "./ratings";
import { readStore, writeStore } from "./store";
import { hasTelegramLogin, sendTelegramPhoto } from "./telegram-login";

const sent = () => new Set(readStore<string[]>("awards-sent", () => []));
const mark = (id: string) => writeStore("awards-sent", [...sent(), id].slice(-300));

async function toAdmins(img: Buffer, name: string, caption: string): Promise<number> {
  if (!hasBaleToken()) return 0;
  let n = 0;
  for (const c of backupState().chats) {
    try {
      await sendBalePhoto(c.id, img, name, caption);
      n++;
    } catch {
      /* next chat */
    }
  }
  return n;
}

/** The week's best predictor(s): their card to them and to the admins. Returns how many fans got it. */
export async function sendWeekAwards(week: number): Promise<number> {
  const done = sent();
  let n = 0;
  for (const w of weekWinners(week)) {
    const id = `predict|${week}|${w.fan.id}`;
    if (done.has(id)) continue;
    const img = await predictorCard(week, w);
    const file = `nassajisport-week${week}-top-predictor.jpg`;
    const site = siteUrl();
    const caption =
      `🏆 تبریک ${w.fan.firstName || w.fan.name}!\n` +
      `شما برترین پیش‌بینی‌کنندهٔ هفتهٔ ${faNum(week)} شدید: ${faNum(w.points)} امتیاز، ${faNum(w.exact)} نتیجهٔ دقیق.\n\n` +
      `این تصویر را در استوری اینستاگرام یا وضعیت پیام‌رسان به اشتراک بگذارید. 📲` +
      (site ? `\n${site}/predict/` : "");
    const reach = fanReach(w.fan);
    if (reach && w.fan.remind !== false) {
      try {
        if (reach.via === "telegram" && hasTelegramLogin()) await sendTelegramPhoto(reach.chat, img, file, caption);
        else if (reach.via === "bale" && hasBaleToken()) await sendBalePhoto(reach.chat, img, file, caption);
        n++;
      } catch {
        /* blocked the bot, or the messenger is unreachable */
      }
    }
    await toAdmins(img, file, `🏆 برترین پیش‌بینی‌کنندهٔ هفتهٔ ${faNum(week)}: ${w.fan.name} (${faNum(w.points)} امتیاز)\nکارت استوری برای انتشار در اینستاگرام، تلگرام یا بله.`);
    mark(id);
  }
  return n;
}

/** Each rating poll that closed in the last 3 days: the fans' player card to the admins, once. */
export async function sendRatingAwards(now = Date.now()): Promise<void> {
  const done = sent();
  for (const p of getPolls()) {
    const id = `rating|${p.key}`;
    if (done.has(id) || isOpenPoll(p, now) || now - Date.parse(p.closesAt) > 3 * 86_400_000) continue;
    const best = pollBest(p);
    if (!best) continue;
    const img = await ratingCard(p);
    if (!img) continue;
    const got = await toAdmins(
      img,
      `nassajisport-${p.round ? `week${p.round}-` : ""}fans-player.jpg`,
      `⭐ بازیکن برتر ${p.round ? `هفتهٔ ${faNum(p.round)} ` : ""}به انتخاب هواداران: ${best.name} (میانگین ${faScore(best.avg)} از ${faNum(best.count)} نمره)\nکارت استوری برای انتشار.`,
    );
    if (got || !backupState().chats.length) mark(id);
  }
}
