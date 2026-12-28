import { readFileSync } from "node:fs";
import withPWA from "@ducanh2912/next-pwa";

const { version } = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8"));

// Netlify's free tier injects <script src="/.netlify/scripts/hud"> (the badge) into every
// HTML response. It is same-origin, so 'self' can't block it — but we only ever load script
// elements from /_next/ (plus inline hydration), so restrict script elements by path.
// script-src-elem leaves workers (sw.js, timer-worker) and every other directive untouched.
// A http:// source also matches https:// (scheme upgrade). Netlify-only: local dev has no badge.
const netlifyBadgeHeaders = process.env.NETLIFY === "true"
  ? [{
      source: "/:path*",
      headers: [{
        key: "Content-Security-Policy",
        value: "script-src-elem 'unsafe-inline' http://*:*/_next/",
      }],
    }]
  : [];

const nextConfig = {
  env: { NEXT_PUBLIC_APP_VERSION: version },
  async headers() {
    return [
      // Font files keep stable names (rename one if its content ever changes).
      { source: "/fonts/:path*", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
      ...netlifyBadgeHeaders,
    ];
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**" },
    ],
  },
  outputFileTracingIncludes: {
    "/api/flavor/pairings": ["./src/data/flavor/**"],
  },
};

// ── PWA / offline caching ────────────────────────────────────────────────────────────────────
// IMPORTANT: @ducanh2912/next-pwa reads `runtimeCaching` from `workboxOptions` (a top-level
// `runtimeCaching` is silently ignored). With extendDefaultRuntimeCaching,
// entries sharing a cacheName with a default REPLACE it; custom entries are registered BEFORE
// the defaults, so each matcher here must be narrow (a broad one would shadow the static-asset
// rules). Matchers are serialised into sw.js — keep them self-contained (no closures/imports).
//
// What changed vs the plugin defaults for page documents ("pages" / "pages-rsc*"):
//  - 32 entries / 24 h  →  600 entries / 60 days: a saved recipe opened yesterday still opens
//    offline, and a library of dozens of recipes (2 documents each) fits.
//  - 3 s network timeout: on a flaky connection fall back to the cached copy instead of hanging.
//  - "pages" cache key ignores the query string, so /recipes/x/cook?servings=3&tm=1 is served by
//    the cached /recipes/x/cook document (the page reads its params client-side).
const PAGE_CACHE = {
  networkTimeoutSeconds: 3,
  expiration: { maxEntries: 600, maxAgeSeconds: 60 * 24 * 60 * 60, purgeOnQuotaError: true },
};

const pwaRuntimeCaching = [
  {
    urlPattern: ({ url, sameOrigin }) => sameOrigin && url.pathname.startsWith("/api/shared-recipes/"),
    handler: "NetworkOnly",
  },
  {
    // Dropbox photos are kept by lib/photoStore under their path; their links change every time.
    urlPattern: ({ url, sameOrigin }) =>
      sameOrigin && url.pathname === "/_next/image" && (url.searchParams.get("url") ?? "").includes("dropboxusercontent.com"),
    handler: "NetworkOnly",
  },
  {
    urlPattern: ({ request, url: { pathname }, sameOrigin }) =>
      request.headers.get("RSC") === "1" && request.headers.get("Next-Router-Prefetch") === "1" &&
      sameOrigin && !pathname.startsWith("/api/"),
    handler: "NetworkFirst",
    options: { cacheName: "pages-rsc-prefetch", ...PAGE_CACHE },
  },
  {
    urlPattern: ({ request, url: { pathname }, sameOrigin }) =>
      request.headers.get("RSC") === "1" && sameOrigin && !pathname.startsWith("/api/"),
    handler: "NetworkFirst",
    options: { cacheName: "pages-rsc", ...PAGE_CACHE },
  },
  {
    // Documents only: same-origin, no file extension, not /api or /_next (those have their own rules).
    urlPattern: ({ url: { pathname }, sameOrigin }) =>
      sameOrigin && !pathname.startsWith("/api/") && !pathname.startsWith("/_next/") &&
      !/\.[a-z0-9]{2,5}$/i.test(pathname),
    handler: "NetworkFirst",
    options: {
      cacheName: "pages",
      ...PAGE_CACHE,
      plugins: [
        {
          cacheKeyWillBeUsed: async ({ request }) => {
            const u = new URL(request.url);
            u.search = "";
            return u.href;
          },
        },
      ],
    },
  },
  {
    // Recipe photos (served through /_next/image): keep far more, for far longer, than the default 64 / 24 h.
    // CacheFirst: a photo we have isn't downloaded again every time it is shown.
    urlPattern: /\/_next\/image\?url=.+$/i,
    handler: "CacheFirst",
    options: {
      cacheName: "next-image",
      expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60, purgeOnQuotaError: true },
    },
  },
];

export default withPWA({
  dest: "public",
  cacheOnFrontEndNav: true,
  aggressiveFrontEndNavCaching: true,
  // Never reload on reconnect: it threw people out of what they were doing after every short drop.
  // useDropboxSync catches up by itself.
  reloadOnOnline: false,
  disable: process.env.NODE_ENV === "development",
  extendDefaultRuntimeCaching: true,
  workboxOptions: {
    runtimeCaching: pwaRuntimeCaching,
    // Illustrations are requested as /illustrations/jar.svg?v=2 (cache-busting) but precached
    // without the query — ignore `v` so the precached copy is found offline.
    ignoreURLParametersMatching: [/^utm_/, /^fbclid$/, /^v$/],
  },
})(nextConfig);
