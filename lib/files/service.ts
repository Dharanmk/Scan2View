import { getDb } from "@/lib/db/client";
import { isAvailable, isOpenDraft } from "@/lib/expiry/expiry";
import type { StoredFile } from "@/lib/generated/prisma/client";
import { isValidId, tokenMatchesHash } from "@/lib/security/tokens";
import { getStorage } from "@/lib/storage";

/** For public pages. Returns null for unknown, expired, deleted, and draft files alike. */
export async function findAvailableFile(id: string): Promise<StoredFile | null> {
  if (!isValidId(id)) return null;
  const file = await getDb().storedFile.findUnique({ where: { id } });
  return file && isAvailable(file, new Date()) ? file : null;
}

/** Like findAvailableFile, but also returns a draft when given its token. */
export async function findReadableFile(
  id: string,
  draftToken: string | undefined,
): Promise<StoredFile | null> {
  if (!isValidId(id)) return null;
  const file = await getDb().storedFile.findUnique({ where: { id } });
  if (!file) return null;

  const now = new Date();
  if (isAvailable(file, now)) return file;
  const mayOpenDraft =
    isOpenDraft(file, now) &&
    draftToken !== undefined &&
    tokenMatchesHash(draftToken, file.deleteTokenHash);
  return mayOpenDraft ? file : null;
}

export type DeleteOutcome = "deleted" | "not-found";

/** A wrong token gives the same outcome as an unknown ID, so it never reveals that a file exists. */
export async function deleteFile(id: string, token: string): Promise<DeleteOutcome> {
  if (!isValidId(id)) return "not-found";
  const file = await getDb().storedFile.findUnique({ where: { id } });
  if (!file || !tokenMatchesHash(token, file.deleteTokenHash)) return "not-found";
  if (file.status === "deleted") return "deleted";

  await removeFile(id);
  return "deleted";
}

/**
 * Deletes every stored copy, then marks the record. If deleting the bytes
 * fails, the record is unchanged and a later attempt can finish the job. Safe
 * to call twice, or from two places at once.
 */
export async function removeFile(id: string): Promise<void> {
  for (;;) {
    const file = await getDb().storedFile.findUnique({ where: { id } });
    if (!file || file.status === "deleted") return;

    const { storageKey, secondaryStorageKey } = file;
    await getStorage().delete(storageKey);
    if (secondaryStorageKey) await getStorage().delete(secondaryStorageKey);
    const { count } = await getDb().storedFile.updateMany({
      where: { id, storageKey, secondaryStorageKey, status: { not: "deleted" } },
      data: {
        status: "deleted",
        deletedAt: new Date(),
        secondaryStorageKey: null,
        secondarySizeBytes: null,
      },
    });
    if (count === 1) return;
    // Processing stored another copy in the meantime, so look again.
  }
}

/** Deletes the copy that was not published. Does nothing when there is none. */
export async function removeSecondaryCopy(id: string): Promise<void> {
  const file = await getDb().storedFile.findUnique({ where: { id } });
  if (file?.status !== "active" || !file.secondaryStorageKey) return;
  const { secondaryStorageKey } = file;
  await getStorage().delete(secondaryStorageKey);
  await getDb().storedFile.updateMany({
    where: { id, secondaryStorageKey },
    data: { secondaryStorageKey: null, secondarySizeBytes: null },
  });
}
