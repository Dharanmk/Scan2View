import { getDb } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import {
  calculateDraftExpiresAt,
  calculateExpiresAt,
  isAvailable,
  isOpenDraft,
} from "@/lib/expiry/expiry";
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
}

type Lifecycle = Pick<StoredFile, "status" | "expiresAt" | "draftExpiresAt">;

/** Saves the bytes and the record together, or neither. */
async function store(file: NewFile, createdAt: Date, lifecycle: Lifecycle) {
  const id = generateId();
  const storageKey = generateId();
  const deleteToken = generateDeleteToken();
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
        ...lifecycle,
      },
    });
  } catch (error) {
    // Without a record nothing would ever clean these bytes up.
    await storage.delete(storageKey);
    throw error;
  }

  return { id, deleteToken };
}

/**
 * Publishes immediately. Once the confirmation step exists, uploads will go
 * through createDraft instead, and confirming will publish them.
 */
export async function createFile(
  file: NewFile & { retentionDays: RetentionDays },
): Promise<UploadResult> {
  const createdAt = new Date();
  const expiresAt = calculateExpiresAt(file.retentionDays, createdAt);
  const { id, deleteToken } = await store(file, createdAt, {
    status: "active",
    expiresAt,
    draftExpiresAt: null,
  });
  return {
    id,
    fileName: file.name,
    viewerUrl: `${getEnv().APP_URL}/f/${id}`,
    expiresAt: expiresAt.toISOString(),
    deleteToken,
  };
}

export interface DraftResult {
  id: string;
  /** Opens and deletes the draft. Only ever returned here. */
  token: string;
  draftExpiresAt: Date;
}

/** Stores a file that nobody can open without the returned token. */
export async function createDraft(file: NewFile): Promise<DraftResult> {
  const createdAt = new Date();
  const draftExpiresAt = calculateDraftExpiresAt(createdAt);
  const { id, deleteToken } = await store(file, createdAt, {
    status: "draft",
    expiresAt: draftExpiresAt,
    draftExpiresAt,
  });
  return { id, token: deleteToken, draftExpiresAt };
}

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

export type DeleteOutcome = "deleted" | "not-found" | "forbidden";

export async function deleteFile(id: string, token: string): Promise<DeleteOutcome> {
  if (!isValidId(id)) return "not-found";
  const file = await getDb().storedFile.findUnique({ where: { id } });
  if (!file) return "not-found";
  if (!tokenMatchesHash(token, file.deleteTokenHash)) return "forbidden";
  if (file.status === "deleted") return "deleted";

  await removeFile(file);
  return "deleted";
}

/**
 * Deletes the bytes first: if that fails, the record is unchanged and a later
 * attempt can finish the job. Safe to call twice, or from two places at once.
 */
export async function removeFile(file: Pick<StoredFile, "id" | "storageKey">): Promise<void> {
  await getStorage().delete(file.storageKey);
  await getDb().storedFile.updateMany({
    where: { id: file.id, status: { not: "deleted" } },
    data: { status: "deleted", deletedAt: new Date() },
  });
}
