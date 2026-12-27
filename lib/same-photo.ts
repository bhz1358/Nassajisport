// Finds copies of one photo, also when it was compressed again or resized (a photo sent both
// normally and "as a file"). Strict on purpose: two posters of one template, or two frames of one
// moment, are different photos.

const W = 64;
const H = 36;
/** Copies in the site's 16:9 frame differ by up to 8 at a point; posters with one other digit, by 10 or more. */
const MOST = 9;

/** The photo as 64×36 gray points; undefined when it can't be read. */
export async function fingerprint(input: string | Buffer): Promise<Uint8Array | undefined> {
  try {
    const sharp = (await import("sharp")).default;
    return new Uint8Array(await sharp(input).rotate().resize(W, H, { fit: "fill", fastShrinkOnLoad: false }).flatten({ background: "#fff" }).grayscale().raw().toBuffer());
  } catch {
    return undefined;
  }
}

export function samePhoto(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const d = Math.abs(a[i] - b[i]);
    if (d > MOST) return false;
    sum += d;
  }
  return sum / a.length <= 1.5;
}

/** Which of the addresses repeat an earlier one: the same address, or a copy of its photo. */
export async function repeated(urls: string[], fileOf: (url: string) => string | null): Promise<Set<number>> {
  const out = new Set<number>();
  const seen: { url: string; print?: Uint8Array }[] = [];
  for (const [i, url] of urls.entries()) {
    const file = fileOf(url);
    const print = file ? await fingerprint(file) : undefined;
    if (seen.some((s) => s.url === url || (print && s.print && samePhoto(s.print, print)))) out.add(i);
    else seen.push({ url, print });
  }
  return out;
}

/** A photo in a post's text with the paragraph or figure that holds nothing else. */
const PHOTO = /<figure\b[^>]*>\s*<img\b[^>]*>\s*(?:<figcaption\b[^>]*>[\s\S]*?<\/figcaption>\s*)?<\/figure>|<p\b[^>]*>\s*<img\b[^>]*>\s*<\/p>|<img\b[^>]*>/gi;
const srcOf = (html: string) => html.match(/<img\b[^>]*?\bsrc=["']([^"']+)["']/i)?.[1] ?? "";

/** The text without the photos `drop` picks (by address and place among the photos). */
export function dropPhotos(html: string, drop: (src: string, index: number) => boolean): string {
  let n = 0;
  return html.replace(PHOTO, (all) => (drop(srcOf(all), n++) ? "" : all));
}
export const photosIn = (html: string) => (html.match(PHOTO) ?? []).map(srcOf);
