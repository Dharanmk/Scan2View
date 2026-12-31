import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { getDb } from "@/lib/db/client";

const MIGRATIONS = path.resolve("prisma/migrations");

/**
 * Points the app at an in-memory PostgreSQL, built from the real migrations, and
 * a temporary upload folder. Await it before anything reads the environment.
 */
export async function createTestApp(env: Record<string, string> = {}) {
  const uploads = mkdtempSync(path.join(tmpdir(), "scan2view-"));

  const database = await PGlite.create();
  for (const entry of readdirSync(MIGRATIONS, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    await database.exec(readFileSync(path.join(MIGRATIONS, entry.name, "migration.sql"), "utf8"));
  }
  // Reached over a socket, so tests use the same driver as production. Port 0 picks a free one.
  const server = new PGLiteSocketServer({ db: database, port: 0, maxConnections: 10 });
  await server.start();

  Object.assign(process.env, {
    APP_URL: "http://localhost:3000",
    DATABASE_URL: `postgres://postgres:postgres@${server.getServerConn()}/postgres`,
    STORAGE_LOCAL_DIR: uploads,
    ...env,
  });

  return {
    storedKeys: (): string[] => readdirSync(uploads),
    async close() {
      await getDb().$disconnect();
      await server.stop();
      await database.close();
      rmSync(uploads, { recursive: true, force: true });
    },
  };
}
