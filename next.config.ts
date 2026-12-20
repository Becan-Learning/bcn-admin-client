import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");
const backendUrl = process.env.BACKEND_URL?.trim().replace(/\/+$/, "");

if (process.env.NODE_ENV === "production" && !backendUrl) {
  throw new Error("BACKEND_URL is required in production");
}

const nextConfig: NextConfig = {
  // Request-time reads (cookies, the session) sit inside Suspense boundaries, as the Next.js
  // "Authentication with Cache Components" guide recommends. Do not turn this off to dodge a build
  // error: wrap the read in <Suspense> instead.
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // The rewrites below proxy the browser's calls, and Next gives up on a proxied call after 30 s by
    // default. Emailing a Coupon's list (up to 200 addresses, one at a time) takes longer, so the proxy
    // waits as long as the browser does (`TIMEOUT_MS.send`, with a margin).
    proxyTimeout: 200_000,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async rewrites() {
    // The browser only talks to this origin, so session cookies stay first-party. The backend
    // holds all Admin authority (ADR 0001).
    return [
      {
        source: "/api/auth/:path*",
        destination: `${backendUrl || "http://localhost:3000"}/api/auth/:path*`,
      },
      {
        source: "/api/v1/:path*",
        destination: `${backendUrl || "http://localhost:3000"}/api/v1/:path*`,
      },
    ];
  },
  async headers() {
    // The admin dashboard is internal: keep every page and response out of search engines.
    return [
      {
        source: "/:path*",
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ];
  },
};

export default withNextIntl(nextConfig);
