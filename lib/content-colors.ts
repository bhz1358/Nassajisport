// Posts from WordPress carry the old editor's text colours inline (black, dark grey,
// white table cells). On the dark theme they become unreadable. Neutral colours are
// the theme's job, so they are removed; real colours (red text, a yellow highlight)
// are kept, and a kept highlight gets dark text so it stays readable.

const NAMED: Record<string, [number, number, number]> = {
  black: [0, 0, 0], white: [255, 255, 255], gray: [128, 128, 128], grey: [128, 128, 128], silver: [192, 192, 192],
  darkgray: [169, 169, 169], darkgrey: [169, 169, 169], dimgray: [105, 105, 105], dimgrey: [105, 105, 105],
  lightgray: [211, 211, 211], lightgrey: [211, 211, 211], gainsboro: [220, 220, 220], whitesmoke: [245, 245, 245],
  red: [255, 0, 0], yellow: [255, 255, 0], blue: [0, 0, 255], navy: [0, 0, 128], green: [0, 128, 0], maroon: [128, 0, 0],
};

function parseColor(v: string): [number, number, number] | undefined {
  const c = v.trim().toLowerCase().replace(/\s*!important$/, "");
  if (NAMED[c]) return NAMED[c];
  let m = c.match(/^#([0-9a-f]{3,8})$/);
  if (m) {
    const h = m[1].length <= 4 ? [...m[1].slice(0, 3)].map((x) => x + x).join("") : m[1].slice(0, 6);
    return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
  }
  m = c.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
  if (m) return [Number(m[1]), Number(m[2]), Number(m[3])];
  return undefined;
}

/** Lightness and saturation (HSL, 0–1). */
function hsl([r, g, b]: [number, number, number]) {
  const max = Math.max(r, g, b) / 255;
  const min = Math.min(r, g, b) / 255;
  const l = (max + min) / 2;
  const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
  return { l, s };
}

/** Black, white, greys, and colours too dark to read on a dark page. */
const neutralOrDarkText = (rgb: [number, number, number]) => {
  const { l, s } = hsl(rgb);
  return s < 0.25 || l < 0.3;
};
/** White and grey page-like backgrounds. */
const plainBackground = (rgb: [number, number, number]) => {
  const { l, s } = hsl(rgb);
  return s < 0.25 || l > 0.85;
};

/** Dark or white text, whichever reads better on a background. */
const textOn = ([r, g, b]: [number, number, number]) => (0.299 * r + 0.587 * g + 0.114 * b > 110 ? "#1a1a1a" : "#ffffff");

/**
 * A text colour picked by a writer, made light or dark enough to read on both the dark and the
 * light theme. Undefined for black, white and greys, which are the theme's own job.
 */
export function readableTextColor(value: string): string | undefined {
  const rgb = parseColor(value);
  if (!rgb) return undefined;
  const { l, s } = hsl(rgb);
  if (s < 0.25) return undefined;
  const [r, g, b] = rgb.map((x) => x / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  const h = (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  const at = (light: number) =>
    [0, 8, 4].map((n) => {
      const k = (n + h / 30) % 12;
      return Math.round(255 * (light - s * Math.min(light, 1 - light) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    }) as [number, number, number];
  let want = l;
  while (want < 0.31 || (luminance(at(want)) < 0.12 && want < 0.9)) want += 0.02;
  while (luminance(at(want)) > 0.42 && want > 0.33) want -= 0.02;
  return want === l ? value : `#${at(want).map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Relative luminance as in WCAG contrast, 0–1. */
const luminance = (rgb: [number, number, number]) =>
  rgb.map((x) => (x / 255 <= 0.04045 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4)).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);

/** The text colour a highlight gets. */
export const textOnBackground = (value: string) => {
  const rgb = parseColor(value);
  return rgb && textOn(rgb);
};

/** Whether a highlight colour is kept when the post is saved (white, greys and near-white are not). */
export const keptHighlight = (value: string) => {
  const rgb = parseColor(value);
  return !!rgb && !plainBackground(rgb);
};

function fixStyle(style: string): string {
  const decls = style.split(";").map((d) => d.trim()).filter(Boolean);
  const out: string[] = [];
  let background: [number, number, number] | undefined;
  let hasColor = false;
  for (const d of decls) {
    const i = d.indexOf(":");
    if (i < 0) continue;
    const prop = d.slice(0, i).trim().toLowerCase();
    const value = d.slice(i + 1).trim();
    if (prop === "color") {
      const rgb = parseColor(value);
      if (rgb && neutralOrDarkText(rgb)) continue;
      hasColor = true;
    } else if (prop === "background-color" || prop === "background") {
      const rgb = parseColor(value);
      if (rgb && plainBackground(rgb)) continue;
      if (rgb) background = rgb;
    }
    out.push(`${prop}: ${value}`);
  }
  // A highlight colour that stays needs text that reads on it in either theme.
  if (background && !hasColor) out.push(`color: ${textOn(background)}`);
  return out.join("; ");
}

export function fixInlineColors(html: string): string {
  return html
    .replace(/\sstyle\s*=\s*(["'])([^"']*)\1/gi, (m, q: string, style: string) => {
      if (!/color|background/i.test(style)) return m;
      const fixed = fixStyle(style);
      return fixed ? ` style=${q}${fixed}${q}` : "";
    })
    .replace(/<font\b([^>]*)>/gi, (m, attrs: string) => {
      const c = attrs.match(/\bcolor\s*=\s*["']?([^"'\s>]+)/i)?.[1];
      const rgb = c ? parseColor(c) : undefined;
      return rgb && neutralOrDarkText(rgb) ? `<font${attrs.replace(/\s*\bcolor\s*=\s*["']?[^"'\s>]+["']?/i, "")}>` : m;
    })
    .replace(/\sbgcolor\s*=\s*["']?([^"'\s>]+)["']?/gi, (m, c: string) => {
      const rgb = parseColor(c);
      return rgb && plainBackground(rgb) ? "" : m;
    });
}
