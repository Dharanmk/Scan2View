import { defineConfig } from "vitest/config";

/** Requests pages from the production build. Run `npm run build` first. */
export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/pages/**/*.test.ts"],
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
