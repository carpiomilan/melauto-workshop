import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  // Headless Chrome for emailed PDFs (lib/pdf.ts): load at runtime with its browser binary.
  serverExternalPackages: ["@sparticuz/chromium", "puppeteer-core"],
  // Its compressed browser isn't imported, so the build won't pick it up by itself: ship it
  // with the job card page, where "Email to customer" runs.
  outputFileTracingIncludes: {
    "/jobs/*": ["./node_modules/@sparticuz/chromium/bin/**"],  // a glob: "[id]" would be a character class
  },
  async redirects() {
    return [{ source: "/", destination: "/dashboard", permanent: false }];
  },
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
