import { NextResponse, type NextRequest } from "next/server";
import { LANG_HEADER, stripLang } from "./lib/i18n/config";

/** /en/… and /ar/… show the same pages as the Persian site, told which language to use. */
export function proxy(request: NextRequest) {
  const url = request.nextUrl.clone();
  const lang = url.pathname.slice(1, 3);
  const path = stripLang(url.pathname);
  // The panel and files have no language: their plain address.
  if (/^\/(admin|panel|uploads|feed|download|en|ar)(\/|$)/.test(path)) {
    url.pathname = path;
    return NextResponse.redirect(url);
  }
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  // The address itself is mapped by rewrites() in next.config: a rewrite from here makes Next call
  // the site over the network when nginx is in front (https outside, http inside).
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ["/en", "/en/:path*", "/ar", "/ar/:path*"] };
