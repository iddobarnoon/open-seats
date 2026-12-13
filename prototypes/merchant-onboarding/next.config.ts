import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the dev-mode badge; it sits on top of the onboarding Back button.
  devIndicators: false,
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
