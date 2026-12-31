import { getDb } from "@/lib/db/client";
import { getEnv } from "@/lib/env";
import { calculateDraftExpiresAt, calculateExpiresAt, isOpenDraft } from "@/lib/expiry/expiry";
import { removeSecondaryCopy } from "@/lib/files/service";
import type { Draft, DraftVersion, PublishedFile } from "@/lib/files/types";
import type { StoredFile } from "@/lib/generated/prisma/client";
import { ImageProcessingError, processImage } from "@/lib/processing/image";
import { type ImageOptions, isProcessable, type ProcessResult } from "@/lib/processing/options";
import { TaskQueue } from "@/lib/processing/queue";
import {
  generateDeleteToken,
  generateId,
  hashToken,
  isValidId,
  tokenMatchesHash,
} from "@/lib/security/tokens";
import { getStorage } from "@/lib/storage";
import type { RetentionDays } from "@/lib/validation/upload-policy";

// Each task may hold a decoded 50 megapixel image, roughly 200 MB, in memory.
const imageQueue = new TaskQueue(2, 8);

interface NewFile {
  name: string;
  mimeType: string;
  content: Uint8Array;
}

/** Stores a file that nobody can open without the returned token. */
export async function createDraft(file: NewFile): Promise<Draft> {
  const id = generateId();
  const storageKey = generateId();
  const token = generateDeleteToken();
  const createdAt = new Date();
  const draftExpiresAt = calculateDraftExpiresAt(createdAt);

  await getStorage().put(storageKey, file.content);
  try {
    await getDb().storedFile.create({
      data: {
        id,
        status: "draft",
        originalName: file.name,
        mimeType: file.mimeType,
        sizeBytes: file.content.byteLength,
        storageKey,
        deleteTokenHash: hashToken(token),
        createdAt,
        expiresAt: draftExpiresAt,
        draftExpiresAt,
      },
    });
  } catch (error) {
    // Without a record nothing would ever clean these bytes up.
    await getStorage().delete(storageKey);
    throw error;
  }
  return { id, token, draftExpiresAt: draftExpiresAt.toISOString() };
}

/** Returns null unless the draft is open and the token belongs to it. */
async function openDraft(id: string, token: string): Promise<StoredFile | null> {
  if (!isValidId(id)) return null;
  const file = await getDb().storedFile.findUnique({ where: { id } });
  if (!file || !isOpenDraft(file, new Date())) return null;
  return tokenMatchesHash(token, file.deleteTokenHash) ? file : null;
}

/** Matches the draft only if nothing changed it since it was read. */
const unchangedDraft = (draft: StoredFile) => ({
  id: draft.id,
  status: "draft" as const,
  secondaryStorageKey: draft.secondaryStorageKey,
});

/**
 * Creates the processed copy of a draft image, replacing an earlier one. The
 * original stays untouched. Returns null when the draft is not available.
 */
export async function processDraft(
  id: string,
  token: string,
  options: ImageOptions,
): Promise<ProcessResult | null> {
  if (!(await openDraft(id, token))) return null;

  return imageQueue.run(async () => {
    // Read again: the draft may have changed while waiting in the queue.
    const draft = await openDraft(id, token);
    const stream = draft && (await getStorage().get(draft.storageKey));
    if (!draft || !stream) return null;
    if (!isProcessable(draft.mimeType)) {
      throw new ImageProcessingError("This file type cannot be processed.");
    }

    const original = Buffer.from(await new Response(stream).arrayBuffer());
    const image = await processImage(original, draft.mimeType, options);
    const secondaryStorageKey = image.outcome === "processed" ? generateId() : null;
    if (image.outcome === "processed" && secondaryStorageKey) {
      await getStorage().put(secondaryStorageKey, image.content);
    }

    let count: number;
    try {
      ({ count } = await getDb().storedFile.updateMany({
        where: unchangedDraft(draft),
        data: {
          secondaryStorageKey,
          secondarySizeBytes: image.outcome === "processed" ? image.result.sizeBytes : null,
        },
      }));
    } catch (error) {
      if (secondaryStorageKey) await getStorage().delete(secondaryStorageKey);
      throw error;
    }
    const obsoleteKey = count === 1 ? draft.secondaryStorageKey : secondaryStorageKey;
    if (obsoleteKey) await getStorage().delete(obsoleteKey);
    if (count === 0) return null;

    if (image.outcome === "unchanged") return image;
    return { outcome: "processed", original: image.original, result: image.result };
  });
}

/** Null when the draft is not available, or has no processed copy. */
export async function readProcessedImage(id: string, token: string) {
  const draft = await openDraft(id, token);
  if (!draft || draft.secondaryStorageKey === null || draft.secondarySizeBytes === null) return null;
  const content = await getStorage().get(draft.secondaryStorageKey);
  const { originalName: name, mimeType, secondarySizeBytes: sizeBytes } = draft;
  return content && { content, name, mimeType, sizeBytes };
}

export type PublishOutcome = PublishedFile | "not-found" | "not-processed";

/** Makes one version of a draft public and deletes the other. */
export async function publishDraft(
  id: string,
  token: string,
  request: { retentionDays: RetentionDays; version: DraftVersion },
): Promise<PublishOutcome> {
  const draft = await openDraft(id, token);
  if (!draft) return "not-found";

  const { storageKey, sizeBytes, secondaryStorageKey, secondarySizeBytes } = draft;
  const usesProcessed = request.version === "processed";
  if (usesProcessed && (secondaryStorageKey === null || secondarySizeBytes === null)) {
    return "not-processed";
  }

  const expiresAt = calculateExpiresAt(request.retentionDays, new Date());
  const { count } = await getDb().storedFile.updateMany({
    where: unchangedDraft(draft),
    data: {
      status: "active",
      expiresAt,
      draftExpiresAt: null,
      // Swapping keeps the unused copy on record until its bytes are really gone.
      ...(usesProcessed &&
        secondaryStorageKey !== null &&
        secondarySizeBytes !== null && {
          storageKey: secondaryStorageKey,
          sizeBytes: secondarySizeBytes,
          secondaryStorageKey: storageKey,
          secondarySizeBytes: sizeBytes,
        }),
    },
  });
  if (count === 0) return "not-found";

  try {
    await removeSecondaryCopy(id);
  } catch (error) {
    // The file is published correctly and the unused copy is not reachable.
    // The cleanup job tries again.
    console.error("The unused copy could not be deleted", error);
  }
  return {
    id,
    fileName: draft.originalName,
    viewerUrl: `${getEnv().APP_URL}/f/${id}`,
    expiresAt: expiresAt.toISOString(),
  };
}
