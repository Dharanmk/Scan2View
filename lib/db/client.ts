import { PrismaPg } from "@prisma/adapter-pg";
import { getEnv } from "@/lib/env";
import { PrismaClient } from "@/lib/generated/prisma/client";

// Kept on globalThis so development reloads do not open extra connections.
const globalStore = globalThis as typeof globalThis & { prisma?: PrismaClient };

export function getDb(): PrismaClient {
  globalStore.prisma ??= new PrismaClient({
    adapter: new PrismaPg({
      connectionString: getEnv().DATABASE_URL,
      max: 10,
      // Without a limit, requests would wait forever for an unreachable database.
      connectionTimeoutMillis: 10_000,
    }),
  });
  return globalStore.prisma;
}
