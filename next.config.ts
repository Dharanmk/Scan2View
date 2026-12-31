import type { NextConfig } from "next";

// Validation happens in lib/env.ts; an invalid value is simply ignored here.
const appUrl = process.env.APP_URL ?? "";

// Sent with every response. The Content Security Policy is added in proxy.ts,
// because it needs a new nonce for each request.
const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  // Viewer links grant access, so other sites must never see them.
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
];

const nextConfig: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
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
