import type { NextConfig } from "next";

// One static route whose data is read in the browser over JSON-RPC, so the
// scaffold's Cache Components / Partial Prefetching flags are left off: they
// add prerender-time checks (Date.now, Math.random) that wallet libraries trip.
const nextConfig: NextConfig = {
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
