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
  url.pathname = path;
  const headers = new Headers(request.headers);
  headers.set(LANG_HEADER, lang);
  return NextResponse.rewrite(url, { request: { headers } });
}

export const config = { matcher: ["/en", "/en/:path*", "/ar", "/ar/:path*"] };
