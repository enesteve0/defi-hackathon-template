import type { NextConfig } from "next";

// One static route whose data is read in the browser over JSON-RPC, so the
// scaffold's Cache Components / Partial Prefetching flags are left off: they
// add prerender-time checks (Date.now, Math.random) that wallet libraries trip.
// Static export for GitHub Pages; the base path is the repository name there.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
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
