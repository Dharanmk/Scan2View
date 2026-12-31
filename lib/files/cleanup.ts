import { getDb } from "@/lib/db/client";
import { removeFile, removeSecondaryCopy } from "@/lib/files/service";

const BATCH_SIZE = 100;

export interface CleanupResult {
  deleted: number;
  /** Files that could not be removed. They are tried again on the next run. */
  failed: number;
}

type Removable =
  | { status: "draft"; draftExpiresAt: { lte: Date } }
  | { status: "active"; expiresAt: { lte: Date } }
  | { status: "active"; secondaryStorageKey: { not: null } };

async function removeMatching(
  where: Removable,
  remove: (id: string) => Promise<void> = removeFile,
): Promise<CleanupResult> {
  const result: CleanupResult = { deleted: 0, failed: 0 };
  let lastId = "";
  for (;;) {
    // Moving forward by ID means a file that keeps failing cannot cause an endless loop.
    const files = await getDb().storedFile.findMany({
      where: { ...where, id: { gt: lastId } },
      orderBy: { id: "asc" },
      take: BATCH_SIZE,
      select: { id: true },
    });
    for (const file of files) {
      try {
        await remove(file.id);
        result.deleted += 1;
      } catch (error) {
        console.error("Cleanup could not remove a file", error);
        result.failed += 1;
      }
    }
    const last = files.at(-1);
    if (!last || files.length < BATCH_SIZE) return result;
    lastId = last.id;
  }
}

/** Removes drafts that were never confirmed. Safe to run repeatedly. */
export function cleanUpExpiredDrafts(now = new Date()): Promise<CleanupResult> {
  return removeMatching({ status: "draft", draftExpiresAt: { lte: now } });
}

/** Removes published files after their retention period. Safe to run repeatedly. */
export function cleanUpExpiredFiles(now = new Date()): Promise<CleanupResult> {
  return removeMatching({ status: "active", expiresAt: { lte: now } });
}

/** Removes unused copies that could not be deleted when their file was published. */
export function cleanUpUnusedCopies(): Promise<CleanupResult> {
  return removeMatching({ status: "active", secondaryStorageKey: { not: null } }, removeSecondaryCopy);
}

export async function runCleanup(now = new Date()) {
  return {
    drafts: await cleanUpExpiredDrafts(now),
    files: await cleanUpExpiredFiles(now),
    unusedCopies: await cleanUpUnusedCopies(),
  };
}
