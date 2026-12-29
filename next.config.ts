import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Self-contained Node server (Dockerfile): no Vercel-specific features.
  output: "standalone",
  // A second build next to the usual one (the staging-mode E2E: .next-staging).
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // The app environment (lib/staging.ts) is always a build-time constant –
  // also when unset – so production builds drop the staging-only code.
  env: {
    NEXT_PUBLIC_APP_ENV: process.env.NEXT_PUBLIC_APP_ENV || (process.env.NODE_ENV === "production" ? "production" : "development"),
  },
  poweredByHeader: false,
  // The public website's photos: AVIF first, WebP otherwise; event covers
  // from the project's Supabase storage are optimised here too (the browser
  // never loads them from storage itself).
  images: {
    formats: ["image/avif", "image/webp"],
    // The optimiser only resizes the website's photos, partner logos and the
    // section logo (the star, an SVG, is served as it is) – no other path.
    localPatterns: [
      { pathname: "/site/photos/**", search: "" },
      { pathname: "/site/partners/**", search: "" },
      { pathname: "/esn-mesa-logo.png", search: "" },
      { pathname: "/esn-mesa-logo-white.png", search: "" },
      { pathname: "/pretzel.svg", search: "" },
    ],
    remotePatterns: supabaseStoragePattern(process.env.NEXT_PUBLIC_SUPABASE_URL),
  },
  // Files read from disk at runtime must be in the standalone bundle: pages
  // rendered on request read their legal texts from legal/*.md, the ESN
  // Activities page the browser script from tools/esn-activities/.
  // Never ship the repo's own documents and tests with the server code: the legal pages read
  // legal/*.md at runtime, and without this the build traces every Markdown file into each
  // function, so every deploy uploads them again (Vercel's daily upload limit, 2026-12-24).
  outputFileTracingExcludes: {
    "/**": ["./docs/**", "./design/**", "./tests/**", "./supabase/**", "./scripts/**", "./*.md", "./components/**/*.md"],
  },
  outputFileTracingIncludes: {
    "/**": ["./legal/*.md", "./tools/esn-activities/*.js"],
    // The website's Open Graph images (lib/site/og.tsx) and its photo slots (content/site/photos.ts).
    "/site/**": ["./node_modules/@fontsource/lato/files/lato-latin-{400,900}-normal.woff", "./public/esn-mesa-logo.png", "./public/site/photos/**"],
  },
  experimental: {
    serverActions: {
      // Actions only carry form data (photos go straight to Drive).
      bodySizeLimit: "1mb",
    },
    // A page loaded ahead (components/HoverLink.tsx) is shown for 30 seconds at most – the least Next.js allows, its default is 5 minutes.
    staleTimes: { static: 30 },
  },
  // Academy pages that were merged into others (2026-12-29): old links and bookmarks still arrive.
  async redirects() {
    return [
      { source: "/academy/first-30-days", destination: "/academy", permanent: false },
      { source: "/academy/complete", destination: "/academy", permanent: false },
      { source: "/academy/paths", destination: "/academy/big-picture", permanent: false },
      { source: "/academy/paths/:path(helper|organizer)", destination: "/academy/guide#your-event", permanent: false },
      { source: "/academy/paths/:path", destination: "/academy/big-picture", permanent: false },
    ];
  },
  // Static files skip proxy.ts; they get the basic headers here.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          // Staging builds (docs/STAGING.md): never indexed.
          ...(process.env.NEXT_PUBLIC_APP_ENV === "staging" ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] : []),
        ],
      },
    ];
  },
};

function supabaseStoragePattern(url: string | undefined) {
  try {
    const u = new URL(url ?? "");
    return [{ protocol: u.protocol.replace(":", "") as "http" | "https", hostname: u.hostname, port: u.port, pathname: "/storage/v1/object/public/**" }];
  } catch {
    return [];
  }
}

export default nextConfig;
