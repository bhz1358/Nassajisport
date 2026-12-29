import { NextResponse, type NextRequest } from "next/server";
import { pagePolicy } from "./lib/csp";
import { LANG_HEADER, stripLang } from "./lib/i18n/config";

/**
 * Every page gets its Content-Security-Policy with a nonce of its own (lib/csp.ts); Next reads it
 * from the request and puts the nonce on its scripts. /en/… and /ar/… show the same pages as the
 * Persian site, told which language to use.
 */
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  const lang = /^\/(en|ar)(?=\/|$)/.exec(request.nextUrl.pathname)?.[1];
  if (lang) {
    const url = request.nextUrl.clone();
    const path = stripLang(url.pathname);
    // The panel and files have no language: their plain address.
    if (/^\/(admin|panel|uploads|feed|download|en|ar)(\/|$)/.test(path)) {
      url.pathname = path;
      return NextResponse.redirect(url);
    }
    headers.set(LANG_HEADER, lang);
  }
  const nonce = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(16))));
  const policy = pagePolicy(nonce, { loose: process.env.CSP_LOOSE === "1", dev: process.env.NODE_ENV === "development" });
  headers.set("Content-Security-Policy", policy);
  // The address itself is mapped by rewrites() in next.config: a rewrite from here makes Next call
  // the site over the network when nginx is in front (https outside, http inside).
  const res = NextResponse.next({ request: { headers } });
  res.headers.set("Content-Security-Policy", policy);
  return res;
}

export const config = {
  matcher: [
    "/en",
    "/en/:path*",
    "/ar",
    "/ar/:path*",
    // Pages. Left out: files, the site's own endpoints and uploads (their bodies would be held in
    // memory here), and requests a loaded page makes for data (no page of their own).
    {
      source: "/((?!_next/|uploads/|go/|download/|feed/|fonts/|icons/|teams/|banners/|vendor/|admin/upload/|admin/cards/|offline\\.html).*)",
      missing: [
        { type: "header", key: "rsc" },
        { type: "header", key: "next-action" },
      ],
    },
  ],
};
