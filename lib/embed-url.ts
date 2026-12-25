/** The player address for a video page's address or its embed code (Aparat, YouTube, Vimeo); undefined for anything else. */
export function embedUrl(input: string): string | undefined {
  const text = input.trim();
  const raw = text.match(/<iframe\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] ?? text.match(/<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["']/i)?.[1] ?? text;
  let u: URL;
  try {
    u = new URL(raw.startsWith("//") ? `https:${raw}` : /^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return undefined;
  }
  const host = u.hostname.toLowerCase().replace(/^(www|m)\./, "");
  if (host === "aparat.com") {
    const hash = u.pathname.match(/^\/(?:v|embed)\/([A-Za-z0-9]+)/)?.[1] ?? u.pathname.match(/\/videohash\/([A-Za-z0-9]+)/)?.[1];
    return hash && `https://www.aparat.com/video/video/embed/videohash/${hash}/vt/frame`;
  }
  if (host === "youtube.com" || host === "youtube-nocookie.com" || host === "youtu.be") {
    const id = host === "youtu.be" ? u.pathname.slice(1).split("/")[0] : (u.searchParams.get("v") ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]+)/)?.[1]);
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : undefined;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = u.pathname.match(/\/(\d+)/)?.[1];
    return id && `https://player.vimeo.com/video/${id}`;
  }
  return undefined;
}
