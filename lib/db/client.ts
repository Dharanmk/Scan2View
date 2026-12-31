import { mkdirSync } from "node:fs";
import path from "node:path";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { getEnv } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";

// Kept on globalThis so development reloads do not open extra connections.
const globalStore = globalThis as typeof globalThis & { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  if (!globalStore.prisma) {
    const url = getEnv().DATABASE_URL;
    mkdirSync(path.dirname(url.slice("file:".length)), { recursive: true });
    globalStore.prisma = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url }) });
  }
  return globalStore.prisma;
}
