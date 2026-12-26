// Which copies of an uploaded photo a page offers, so a phone doesn't download a 1600 px picture
// for a small card. /uploads/x.webp?w=480 is made on first use (lib/photo-resize.ts).

export const PHOTO_WIDTHS = [320, 480, 800, 1200, 1600];
const LOCAL_PHOTO = /^\/uploads\/[^?#]+\.(jpe?g|png|webp|avif)$/i;

/** What the browser needs to choose: `sizes` is how wide the picture is shown. */
export function photoSet(src: string, sizes: string): { srcSet?: string; sizes?: string; src: string } {
  if (!LOCAL_PHOTO.test(src)) return { src };
  // A srcset is split at spaces and commas; what is already encoded stays as it is.
  const url = encodeURI(src).replace(/%25([0-9a-f]{2})/gi, "%$1").replaceAll(",", "%2C");
  return { srcSet: PHOTO_WIDTHS.map((w) => `${url}?w=${w} ${w}w`).join(", "), sizes, src };
}

/** A photo inside a post's text (740 px wide at most). No srcset there: it would stretch small pictures to the column. */
export const bodyPhoto = (src: string) => (LOCAL_PHOTO.test(src) ? `${src}?w=1200` : src);
