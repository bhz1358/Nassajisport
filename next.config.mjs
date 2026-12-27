/** @type {import('next').NextConfig} */
const nextConfig = {
  // WordPress permalinks end with "/", keep them identical so old links keep working.
  trailingSlash: true,
  // Don't announce the framework in every response.
  poweredByHeader: false,
  experimental: {
    // Admin uploads: images, videos and the WordPress export file.
    serverActions: { bodySizeLimit: "64mb" },
    // The same for what passes proxy.ts (/en, /ar): fan reports with a video; the default is 10 MB.
    proxyClientMaxBodySize: "64mb",
  },
  // One address per page for search engines: www.<domain> → <domain> (permanent).
  async redirects() {
    return [
      // Files (sitemap.xml, images …) keep their name; pages keep the trailing slash: one hop.
      {
        source: "/:file((?:.*/)?[^/]+\\.[A-Za-z0-9]+)",
        has: [{ type: "host", value: "www\\.(?<apex>.+)" }],
        destination: "https://:apex/:file",
        permanent: true,
      },
      { source: "/", has: [{ type: "host", value: "www\\.(?<apex>.+)" }], destination: "https://:apex/", permanent: true },
      {
        source: "/:path+",
        has: [{ type: "host", value: "www\\.(?<apex>.+)" }],
        destination: "https://:apex/:path+/",
        permanent: true,
      },
      // Old WordPress addresses that Google (and other sites) still link to.
      // Images: /wp-content/uploads/… is served as /uploads/… now (Google Images keeps their ranking).
      { source: "/wp-content/uploads/:file*", destination: "/uploads/:file*", permanent: true },
      // AMP copies of posts (…/amp/) → the post itself.
      { source: "/:path+/amp", destination: "/:path+/", permanent: true },
      // Feeds of a category or a post → the site's feed.
      { source: "/:path+/feed", destination: "/feed/", permanent: true },
    ];
  },
  // English and Arabic: the same pages; proxy.ts tells them the language.
  async rewrites() {
    return { beforeFiles: ["en", "ar"].map((l) => ({ source: `/${l}/:path*`, destination: "/:path*" })) };
  },
  async headers() {
    const common = [
      // Browsers must not guess a file's type (an upload can't run as a script).
      { key: "X-Content-Type-Options", value: "nosniff" },
      // Other sites may not show these pages in a frame (clickjacking).
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(self), geolocation=(), payment=()" },
      // Where pages may load things from. Scripts only from this site (Next's own inline
      // bootstrap needs 'unsafe-inline'); no plugins; frames only from the video sites posts embed;
      // the page may talk only to this site, so injected code couldn't send data elsewhere (the wss
      // address is the voice rooms' connection, which older Safari doesn't count as 'self').
      {
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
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
        ].join("; "),
      },
      { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      // Strict-Transport-Security is sent by nginx (deploy/harden.sh): the build doesn't see the
      // server's settings, so it couldn't know when the site runs on HTTPS.
    ];
    return [
      { source: "/:path*", headers: common },
      // Site images in public/ keep their names: kept for some days, then refreshed quietly.
      // A changed logo, banner or font needs a new name.
      ...[["/logo:rest(.*)\\.webp", 30], ["/banners/:file*", 30], ["/fonts/:file*", 365], ["/icons/:file*", 1], ["/teams/:file*", 1]].map(([source, days]) => ({
        source,
        headers: [{ key: "Cache-Control", value: `public, max-age=${days * 86400}, stale-while-revalidate=604800` }],
      })),
      // The panel and sign-in pages are never stored by browsers or proxies, nor indexed.
      ...["/admin/:path*", "/panel/:path*"].map((source) => ({
        source,
        headers: [{ key: "Cache-Control", value: "no-store" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }],
      })),
    ];
  },
};

export default nextConfig;
