import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // All data screens are client components that read from route handlers,
  // so the classic (non cache-components) model keeps every handler dynamic.
  serverExternalPackages: ["better-sqlite3"],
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
