// Reads a Telegram channel post into a news post: a ✅ at the very start marks a post for the
// site, the first line after it is the headline, the rest is the text, hashtags become tags, and
// the channel's own sign-off lines (its @id, t.me link, "join us") are left out.

export const PUBLISH_MARK = "✅";
/** On the first line: the post goes to the section «روایات نیمه شب». */
export const MIDNIGHT_MARK = "🎱";
/** The marks used until December 2026: 🌍 at the end, 🔸 before the headline. Posts already on the site still follow them when edited. */
export const OLD_PUBLISH_MARK = "🌍";
export const OLD_TITLE_MARK = "🔸";

const EMOJI = /[\p{Extended_Pictographic}\u{1F1E6}-\u{1F1FF}\u{FE0F}\u{200D}\u{20E3}]/gu;
/** Spaces and invisible direction marks a phone keyboard can leave before the ✅. */
const LEAD = /^[\s\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]+/;

/** Is 🎱 on the post's first line? */
export const isMidnight = (text: string) => text.replace(LEAD, "").split("\n")[0].includes(MIDNIGHT_MARK);

/** 🎱 anywhere: for past posts, listed and checked by an admin before anything is made. */
export const hasMidnightMark = (text: string) => text.includes(MIDNIGHT_MARK) || SERIES.test(text.trim().split("\n")[0]);
/** The channel's own headline for these stories («نیمه شب به وقت …»), sometimes posted with another emoji. */
const SERIES = /^[^\p{L}]*نیمه[\s\u200c]*(ی\s*)?شب به وقت/u;

/** Does the post start with ✅, or carry 🎱 on its first line? */
export const isForSite = (text: string) => text.replace(LEAD, "").startsWith(PUBLISH_MARK) || isMidnight(text);

/** The section's own name in front of a headline ("روایات نیمه شب: …"), or alone on the line above it. */
const SECTION_NAME = /^روایات\s*نیمه[\s\u200c]*شب(?=$|[\s:：|،\-–—])[\s:：|،\-–—]*/u;

/** Does the post end with 🌍, the old mark (ignoring spaces, hashtags and the channel's sign-off after it)? */
export function hasOldMark(text: string): boolean {
  const lines = text.trim().split(/\n/).map((l) => l.trim()).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (lines[i].includes(OLD_PUBLISH_MARK)) return true;
    if (!isSignOff(lines[i]) && !/^(#\S+\s*)+$/.test(lines[i])) return false;
  }
  return false;
}

/** The channel's sign-off: an @id, a t.me / channel link, "join"/"عضو شوید", or only emoji. */
export function isSignOff(line: string): boolean {
  const l = line.replace(EMOJI, "").trim();
  if (!l) return true;
  return (
    /^(@\w{4,}\s*)+$/.test(l) ||
    /^(https?:\/\/)?(t\.me|telegram\.me)\/\S+$/i.test(l) ||
    /(عضو\s*شوید|عضویت|join\s*us|کانال\s*ما|به\s*ما\s*بپیوندید|👇)/i.test(line) && l.length < 60 && (/@\w{4,}|t\.me\//i.test(l) || l.length < 25)
  );
}

export type ParsedPost = { title: string; paragraphs: string[]; tags: string[] };

const TITLE_MAX = 140;

/** A first line that is really a whole text: its first sentence is the headline, the rest goes to the text. */
function splitLong(line: string): { title: string; rest: string } {
  if (line.length <= TITLE_MAX) return { title: line, rest: "" };
  const end = [...line.matchAll(/[.!؟?؛](?=\s)/g)].map((m) => m.index).find((i) => i >= 15 && i <= TITLE_MAX);
  if (end !== undefined) return { title: line.slice(0, end + 1).replace(/[.؛]$/, ""), rest: line.slice(end + 1).trim() };
  // No sentence ends in time: a shortened headline, with the full text below.
  return { title: `${line.slice(0, TITLE_MAX - 30).replace(/\s+\S*$/, "").replace(/[،:\-–\s]+$/, "")}…`, rest: line };
}

export function parsePost(text: string): ParsedPost {
  const lines = text.replace(/\r/g, "").split("\n");
  // Hashtags anywhere become tags ("#نساجی_مازندران" → "نساجی مازندران").
  const tags = [...new Set([...text.matchAll(/#([\p{L}\p{N}_]+)/gu)].map((m) => m[1].replace(/_/g, " ").trim()).filter((t) => t.length > 1 && !/^admin\s*\d*$/i.test(t)))]; // «#admin13» signs the channel's editor
  const titleAt = isForSite(text) ? -1 : lines.findIndex((l) => l.includes(OLD_TITLE_MARK));
  const midnight = hasMidnightMark(text);
  const clean = (l: string) => {
    const c = l.replace(EMOJI, " ").replace(/#[\p{L}\p{N}_]+/gu, " ").replace(LEAD, "").replace(/\s+/g, " ").trim();
    return midnight ? c.replace(SECTION_NAME, "") : c;
  };
  const pick = titleAt >= 0 ? titleAt : lines.findIndex((l) => clean(l));
  const { title, rest } = splitLong(clean(lines[pick] ?? "").replace(/^[\s:،\-–]+|[\s:،\-–]+$/g, ""));
  // Body: everything else, without the marks, hashtag-only lines and the sign-off at the end.
  const body = [rest, ...lines.filter((_, i) => i !== pick && (i > pick || clean(lines[i])))].map((l) => l.replace(OLD_PUBLISH_MARK, "").replaceAll(MIDNIGHT_MARK, "").trimEnd());
  while (body.length && (!body.at(-1)!.trim() || isSignOff(body.at(-1)!) || /^(#\S+\s*)+$/.test(body.at(-1)!.trim()))) body.pop();
  const paragraphs = body
    .join("\n")
    .split(/\n\s*\n|\n/)
    .map((p) => p.replace(/#[\p{L}\p{N}_]+/gu, "").replace(/^[\s\u{1F538}\u{1F539}\u{25AA}\u{25AB}▫️▪️•◾◽🔻🔺✅🎱☑️⚽️⚽]+/u, "").replace(/\s+/g, " ").trim())
    .filter((p) => p && p.replace(EMOJI, "").trim());
  return { title, paragraphs, tags };
}

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Paragraphs → HTML, with web addresses as links. */
export function paragraphsToHtml(paragraphs: string[]): string {
  return paragraphs
    .map((p) => `<p>${escapeHtml(p).replace(/https?:\/\/[^\s<]+/g, (u) => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`)}</p>`)
    .join("");
}
