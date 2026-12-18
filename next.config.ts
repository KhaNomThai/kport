import type { NextConfig } from "next";

/**
 * Security headers on every response. The CSP only sets the directives that
 * can't break Next.js (no script-src): a full script CSP needs per-request
 * nonces, which would turn every page dynamic.
 */
const securityHeaders = [
  // Nobody may embed KPort in a frame (clickjacking). CSP version for modern browsers.
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Content-Security-Policy",
    value:
      "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), browsing-topics=()",
  },
  // HTTPS only for 2 years; browsers ignore this header on plain http://localhost.
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains",
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // Pre-multi-portfolio URLs (bookmarks, old links) land on the overview.
  async redirects() {
    return ["/dashboard", "/transactions", "/import"].map((source) => ({
      source,
      destination: "/portfolios",
      permanent: false,
    }));
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
