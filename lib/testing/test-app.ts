import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getDb } from "@/lib/db/client";

const MIGRATIONS = path.resolve("prisma/migrations");

/**
 * Points the app at a temporary database, built from the real migrations, and a
 * temporary upload folder. Call it before anything reads the environment.
 */
export function createTestApp(env: Record<string, string> = {}) {
  const directory = mkdtempSync(path.join(tmpdir(), "scan2view-"));
  const databaseFile = path.join(directory, "test.db");
  const uploads = path.join(directory, "uploads");

  const database = new DatabaseSync(databaseFile);
  for (const entry of readdirSync(MIGRATIONS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    database.exec(readFileSync(path.join(MIGRATIONS, entry.name, "migration.sql"), "utf8"));
  }
  database.close();

  Object.assign(process.env, {
    APP_URL: "http://localhost:3000",
    DATABASE_URL: `file:${databaseFile}`,
    STORAGE_LOCAL_DIR: uploads,
    ...env,
  });

  return {
    storedKeys(): string[] {
      try {
        return readdirSync(uploads);
      } catch {
        return [];
      }
    },
    async close() {
      await getDb().$disconnect();
      rmSync(directory, { recursive: true, force: true });
    },
  };
}
