import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

/** Tests against a real bucket. Run with `npm run test:integration`. */
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL(".", import.meta.url)) },
  },
  test: {
    environment: "node",
    include: ["tests/integration/**/*.test.ts"],
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
