import { existsSync } from "node:fs";
import { defineConfig } from "prisma/config";
import { DEFAULT_DATABASE_URL } from "./lib/env";

// Same precedence as Next.js: real variables, then .env.local, then .env.
for (const file of [".env.local", ".env"]) {
  if (existsSync(file)) process.loadEnvFile(file);
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env.DATABASE_URL || DEFAULT_DATABASE_URL },
});
