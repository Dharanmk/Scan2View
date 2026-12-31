import { defineConfig } from "prisma/config";
import { loadEnvFiles } from "./lib/load-env-files";

loadEnvFiles();

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  // Empty is fine for `prisma generate`, which runs on install without a database.
  datasource: { url: process.env.DATABASE_URL ?? "" },
});
