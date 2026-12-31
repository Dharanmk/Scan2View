import type { NextConfig } from "next";

// Validation happens in lib/env.ts; an invalid value is simply ignored here.
const appUrl = process.env.APP_URL ?? "";

const nextConfig: NextConfig = {
  // Development only: lets phones load the dev server through a tunnel.
  allowedDevOrigins: URL.canParse(appUrl) ? [new URL(appUrl).hostname] : [],
  poweredByHeader: false,
  // Agent guidance lives in CLAUDE.md; stop `next dev` from generating AGENTS.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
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
