// The Content-Security-Policy of the site's pages (sent by proxy.ts, a fresh nonce per page).
// Scripts run only when they are the site's own files or carry the page's nonce (Next puts it on
// its inline bootstrap): a script that got into a post or a name doesn't run. No plugins; frames
// only from the video sites posts embed; the page may talk only to this site, so injected code
// couldn't send data elsewhere (the wss address is the voice rooms' connection, which older Safari
// doesn't count as 'self'). Styles stay inline: React's style attributes and posts' colours are.

/** `loose`: the policy before nonces; CSP_LOOSE=1 in /etc/nassaji.env brings it back at once. */
export function pagePolicy(nonce: string, { loose = false, dev = false } = {}): string {
  return [
    "default-src 'self'",
    `script-src 'self' ${loose ? "'unsafe-inline'" : `'nonce-${nonce}'`}${dev ? " 'unsafe-eval'" : ""}`,
    ...(loose ? [] : ["script-src-attr 'none'"]),
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: https:",
    "font-src 'self' data:",
    "connect-src 'self' wss://nassajisport.com",
    "frame-src https://www.aparat.com https://aparat.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'self'",
  ].join("; ");
}
