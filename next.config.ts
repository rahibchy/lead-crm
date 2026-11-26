import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Cache Components / Partial Prerendering are off: they hang on Cloudflare Workers today
  // (OpenNext: "Cache Components are not fully supported on Cloudflare yet"). Pages still stream
  // through <Suspense> and loading.tsx.
  cacheComponents: false,
  async redirects() {
    return [{ source: "/p/:projectId", destination: "/p/:projectId/board", permanent: false }];
  },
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

import('@opennextjs/cloudflare').then(m => m.initOpenNextCloudflareForDev());
