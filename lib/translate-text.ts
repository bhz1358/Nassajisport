// Preparing texts for the translation service and checking what comes back.

/** Splits a post's HTML between blocks into parts of about `max` characters, so answers aren't cut off. */
export function htmlChunks(html: string, max = 5000): string[] {
  const parts = html.split(/(?<=<\/(?:p|h[1-6]|ul|ol|figure|blockquote|table|div)>)/i);
  const out: string[] = [];
  for (const p of parts) {
    if (out.length && out[out.length - 1].length + p.length <= max) out[out.length - 1] += p;
    else out.push(p);
  }
  return out.filter(Boolean);
}

/** An answer wrapped in a ``` block, without the wrapping. */
export const unfence = (s: string) => s.trim().replace(/^```[a-z]*\s*\n?/i, "").replace(/\n?```$/, "").trim();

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
