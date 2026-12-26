// A fan report on its way through Telegram: the message an admin gets, ready to be forwarded to
// the channel, and how the channel post is recognised as that report. Pure functions.

import { OLD_PUBLISH_MARK, OLD_TITLE_MARK, parsePost, PUBLISH_MARK } from "./telegram-parse.ts";

export const FAN_TAG = "خبرنگار هوادار";
const CREDIT = "📸 خبرنگار هوادار: ";
/** Telegram allows 1024 characters under a photo or video: a longer text is cut there, not on the site. */
export const MORE = "ادامهٔ گزارش در سایت نساجی اسپرت";
// A little under the limits: line ends grow by one character each in an upload form.
const CAPTION_MAX = 980;
const TEXT_MAX = 4000;

export function channelText(r: { title: string; text: string; fanName: string }, hasMedia: boolean): string {
  const clean = (s: string) => [PUBLISH_MARK, OLD_PUBLISH_MARK, OLD_TITLE_MARK].reduce((t, m) => t.replaceAll(m, ""), s).trim();
  const make = (body: string) =>
    [`${PUBLISH_MARK} ${clean(r.title)}`, body, `${CREDIT}${clean(r.fanName)}`, `#${FAN_TAG.replace(/ /g, "_")}`].filter(Boolean).join("\n\n");
  const text = clean(r.text).replace(/\r/g, "");
  const max = hasMedia ? CAPTION_MAX : TEXT_MAX;
  const over = make(text).length - max;
  if (over <= 0) return make(text);
  const room = text.length - over - MORE.length - 4;
  const cut = text.slice(0, Math.max(0, room)).replace(/\s+\S*$/, "");
  return make(`${cut}…\n\n${MORE}`);
}

/** Takes the «📸 خبرنگار هوادار: name» line out of the text; `cut` says the text was shortened. */
export function readCredit(paragraphs: string[]): { name?: string; paragraphs: string[]; cut: boolean } {
  const isCredit = (p: string) => /^\W*خبرنگار\s+هوادار\s*[:：]/u.test(p.replace(/^[^\p{L}]+/u, ""));
  const line = paragraphs.find(isCredit);
  return {
    name: line?.split(/[:：]/).slice(1).join(":").trim().slice(0, 60) || undefined,
    paragraphs: paragraphs.filter((p) => !isCredit(p) && p !== MORE),
    cut: paragraphs.includes(MORE),
  };
}

type Known = { id: string; title: string; status: string; tg?: { uid: string }[] };

const sameTitle = (a: string, b: string) => {
  const n = (s: string) => parsePost(s).title.replace(/[\s\u200c]+/g, " ").trim();
  return !!n(a) && n(a) === n(b);
};

/**
 * The report a channel post was made from: by its files (Telegram gives a file the same unique
 * id everywhere), else, for a post tagged #خبرنگار_هوادار, by its title.
 */
export function findReport<T extends Known>(reports: T[], uids: string[], title: string, tagged: boolean): T | undefined {
  const open = reports.filter((r) => r.status !== "rejected");
  const byFile = open.find((r) => r.tg?.some((f) => uids.includes(f.uid)));
  if (byFile || !tagged) return byFile;
  const byTitle = open.filter((r) => sameTitle(r.title, title));
  return byTitle.find((r) => r.status === "pending") ?? byTitle[0];
}
