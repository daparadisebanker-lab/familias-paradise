import path from "node:path";

import type { NextConfig } from "next";

// This app lives in a subdirectory of the public-site repository for now and has its own
// lockfile. Pin both roots to this directory so Next.js never infers the repository root
// (and its lockfile) as the workspace. When the app moves to its own repository these lines
// keep working unchanged.
const appRoot = path.resolve(import.meta.dirname);

const nextConfig: NextConfig = {
  turbopack: { root: appRoot },
  outputFileTracingRoot: appRoot,
  poweredByHeader: false,
  reactStrictMode: true,
  // Next 16 logs every Server Function call with its arguments in the dev terminal. Those
  // arguments are family replies, captures and names: keep them out of logs, even fictional
  // ones, so a terminal paste or a shared screen never carries content (CLAUDE.md: logs carry
  // ids and error codes only). Production never logged them.
  logging: { serverFunctions: false },
  // PGlite ships WASM and data files that must be loaded from node_modules at runtime.
  serverExternalPackages: ["@electric-sql/pglite", "postgres", "sharp"],
  // Only the school's website photos (src/content/photos.ts) go through the image optimizer.
  // The window's own photos are private, signed and served as they are (`unoptimized`).
  images: { localPatterns: [{ pathname: "/photos/web/**", search: "" }] },
  async headers() {
    // The Content-Security-Policy (with a per-request nonce) is set in src/proxy.ts.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive, nosnippet, noimageindex" },
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
          { key: "Cross-Origin-Resource-Policy", value: "same-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(self), microphone=(self), geolocation=(), payment=(), usb=(), interest-cohort=()",
          },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        ],
      },
    ];
  },
};

export default nextConfig;
