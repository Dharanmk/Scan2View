import { getDb } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { calculateExpiresAt, isAvailable } from "@/lib/expiry/expiry";
import type { UploadResult } from "@/lib/files/types";
import type { StoredFile } from "@/lib/generated/prisma/client";
import {
  generateDeleteToken,
  generateId,
  hashToken,
  isValidId,
  tokenMatchesHash,
} from "@/lib/security/tokens";
import { getStorage } from "@/lib/storage";
import type { RetentionDays } from "@/lib/validation/upload-policy";

interface NewFile {
  name: string;
  mimeType: string;
  content: Uint8Array;
  retentionDays: RetentionDays;
}

export async function createFile(file: NewFile): Promise<UploadResult> {
  const id = generateId();
  const storageKey = generateId();
  const deleteToken = generateDeleteToken();
  const createdAt = new Date();
  const expiresAt = calculateExpiresAt(file.retentionDays, createdAt);
  const storage = getStorage();

  await storage.put(storageKey, file.content);
  try {
    await getDb().storedFile.create({
      data: {
        id,
        originalName: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.content.byteLength,
        storageKey,
        deleteTokenHash: hashToken(deleteToken),
        createdAt,
        expiresAt,
      },
    });
  } catch (error) {
    // Without a record nothing would ever clean these bytes up.
    await storage.delete(storageKey);
    throw error;
  }

  return {
    id,
    fileName: file.name,
    viewerUrl: `${getEnv().APP_URL}/f/${id}`,
    expiresAt: expiresAt.toISOString(),
    deleteToken,
  };
}

/** Returns null for unknown, expired, and deleted files alike. */
export async function findAvailableFile(id: string): Promise<StoredFile | null> {
  if (!isValidId(id)) return null;
  const file = await getDb().storedFile.findUnique({ where: { id } });
  return file && isAvailable(file, new Date()) ? file : null;
}

export type DeleteOutcome = "deleted" | "not-found" | "forbidden";

export async function deleteFile(id: string, token: string): Promise<DeleteOutcome> {
  if (!isValidId(id)) return "not-found";
  const file = await getDb().storedFile.findUnique({ where: { id } });
  if (!file) return "not-found";
  if (!tokenMatchesHash(token, file.deleteTokenHash)) return "forbidden";
  if (file.deletedAt) return "deleted";

  // Bytes first: if this fails the record stays active and the user can retry.
  await getStorage().delete(file.storageKey);
  await getDb().storedFile.update({ where: { id }, data: { deletedAt: new Date() } });
  return "deleted";
}
