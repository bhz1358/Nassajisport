// Preparing texts for the translation service and checking what comes back.

const htmlBlocks = (html: string) => html.split(/(?<=<\/(?:p|h[1-6]|ul|ol|figure|blockquote|table|div)>)/i);
/** Splits a post's HTML between blocks into parts of about `max` characters, so answers aren't cut off. */
export function htmlChunks(html: string, max = 5000): string[] {
  const parts = htmlBlocks(html);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1].length + p.length <= max) out[out.length - 1] += p;
    else out.push(p);
  }
  return out.filter(Boolean);
}

/** The words of `other` (the same post in another language) that belong to each of these chunks. */
export function sameWords(chunks: string[], other: string): string[] {
  const sizes = chunks.map((c) => htmlBlocks(c).filter(Boolean).length);
  const all = htmlBlocks(other).filter(Boolean);
  if (sizes.reduce((a, b) => a + b, 0) !== all.length) return chunks.map(() => "");
  return sizes.map((n) => all.splice(0, n).join(" ").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim());
}

/** An answer wrapped in a ``` block, without the wrapping. */
export const unfence = (s: string) => s.trim().replace(/^```[a-z]*\s*\n?/i, "").replace(/\n?```$/, "").trim();

/** Persian keyboards' ye and kaf as Arabic writes them. */
export const arabicLetters = (s: string) => s.replace(/ی/g, "ي").replace(/ک/g, "ك");

/** The answer is still Persian: small models sometimes hand the text back instead of translating it. */
export function stillPersian(lang: "en" | "ar", out: string): boolean {
  const text = out.replace(/<[^>]*>/g, " ");
  const letters = text.match(/\p{L}/gu) ?? [];
  const words = text.split(/[^\p{L}\u200c]+/u).filter(Boolean);
  if (lang === "ar" && words.filter((w) => /^(?:به|از|را|با|است|شد|این|برای|که|می|در|تا|و?یک)$/.test(w.replace(/ي/g, "ی").replace(/ك/g, "ک"))).length / (words.length || 1) > 0.08) return true;
  // English: hardly any Arabic script; Arabic: hardly any of the letters and little words only Persian has.
  const wrong = letters.filter((c) => (lang === "en" ? /[\u0600-\u06ff]/ : /[پچژگ]/).test(c)).length;
  return letters.length > 0 && wrong / letters.length > (lang === "en" ? 0.15 : 0.04);
}

/** The JSON array of strings in an answer, also with words around it. */
export function jsonStrings(s: string): string[] | undefined {
  try {
    const v: unknown = JSON.parse(s.slice(s.indexOf("["), s.lastIndexOf("]") + 1));
    return Array.isArray(v) && v.every((x) => typeof x === "string") ? v : undefined;
  } catch {
    return undefined;
  }
}

const addresses = (html: string) => [...html.matchAll(/\b(?:src|href|poster)\s*=\s*["']([^"']*)["']/gi)].map((m) => m[1].replace(/&amp;/g, "&")).sort().join("\n");
const blocks = (html: string) => (html.match(/<(?:p|img|video|iframe|h[1-6]|li|figure)\b/gi) ?? []).length;

/** The translation has the same pictures, links and blocks as the original. */
export const sameMarkup = (a: string, b: string) => addresses(a) === addresses(b) && blocks(a) === blocks(b);
