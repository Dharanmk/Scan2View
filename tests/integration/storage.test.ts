import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET } from "@/app/api/files/[id]/route";
import { getDb } from "@/lib/db/client";
import type { S3Settings } from "@/lib/env";
import { runCleanup } from "@/lib/files/cleanup";
import { createDraft, publishDraft } from "@/lib/files/drafts";
import { deleteFile } from "@/lib/files/service";
import { generateId } from "@/lib/security/tokens";
import { getStorage } from "@/lib/storage";
import { testStorageContract } from "@/lib/storage/contract";
import { createS3Storage } from "@/lib/storage/s3";
import { readTestBucket } from "@/lib/testing/integration-target";
import { createTestApp } from "@/lib/testing/test-app";
import { MAX_UPLOAD_BYTES } from "@/lib/validation/upload-policy";

/** Read without loading, so the app's own credentials never reach these tests. */
const readEnvFile = (file: string) => (existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {});

const bucket = readTestBucket(
  { ...readEnvFile(".env.test.local"), ...process.env },
  { ...readEnvFile(".env"), ...readEnvFile(".env.local"), ...process.env },
);
// Written directly, because Vitest does not show console output of skipped files.
if (!bucket) {
  process.stderr.write("Integration tests skipped: TEST_S3_* is not set. See .env.example.\n");
}

const sha256 = (data: Uint8Array) => createHash("sha256").update(data).digest("hex");

describe.skipIf(!bucket)("a real bucket", () => {
  const settings = bucket as S3Settings;

  describe("driver", () => {
    testStorageContract(() => createS3Storage(settings));

    it("keeps the largest allowed file intact", async () => {
      const storage = createS3Storage(settings);
      const key = generateId();
      const content = randomBytes(MAX_UPLOAD_BYTES);
      try {
        await storage.put(key, content);
        const stored = await new Response(await storage.get(key)).arrayBuffer();
        expect(sha256(new Uint8Array(stored))).toBe(sha256(content));
      } finally {
        await storage.delete(key);
      }
    });

    it("lets only one of two simultaneous uploads use a key", async () => {
      const storage = createS3Storage(settings);
      const key = generateId();
      try {
        const results = await Promise.allSettled(
          ["a", "b"].map((text) => storage.put(key, new TextEncoder().encode(text))),
        );
        expect(results.map(({ status }) => status).sort()).toEqual(["fulfilled", "rejected"]);
      } finally {
        await storage.delete(key);
      }
    });

    it("does not let anyone read a file without credentials", async () => {
      const storage = createS3Storage(settings);
      const key = generateId();
      const host = settings.S3_ENDPOINT ?? `https://s3.${settings.S3_REGION}.amazonaws.com`;
      try {
        await storage.put(key, new TextEncoder().encode("private"));
        const response = await fetch(`${host}/${settings.S3_BUCKET}/${key}`);
        expect(response.ok).toBe(false);
        expect(await response.text()).not.toContain("private");
      } finally {
        await storage.delete(key);
      }
    });

    it("reports wrong credentials as an error, not as a missing file", async () => {
      const storage = createS3Storage({ ...settings, S3_SECRET_ACCESS_KEY: "0".repeat(64) });
      await expect(storage.get(generateId())).rejects.toThrow();
    });
  });

  describe("app", () => {
    let app: Awaited<ReturnType<typeof createTestApp>>;
    beforeAll(async () => {
      app = await createTestApp({
        STORAGE_DRIVER: "s3",
        ...settings,
        S3_ENDPOINT: settings.S3_ENDPOINT ?? "",
      });
    });
    afterAll(async () => {
      // The database is new and in memory, so this only finds files made here.
      await getDb().storedFile.updateMany({
        data: { expiresAt: new Date(0), draftExpiresAt: new Date(0) },
      });
      await runCleanup();
      await app.close();
    });

    const content = Buffer.from("%PDF-1.7 integration");
    const publishFile = async () => {
      const draft = await createDraft({ name: "a.pdf", mimeType: "application/pdf", content });
      await publishDraft(draft.id, draft.token, { retentionDays: 1, version: "original" });
      const { storageKey } = await getDb().storedFile.findUniqueOrThrow({ where: { id: draft.id } });
      return { ...draft, storageKey };
    };
    const download = (id: string) =>
      GET(new Request("http://localhost"), { params: Promise.resolve({ id }) });

    it("serves a file until it is deleted, and never reveals where it is stored", async () => {
      const { id, token, storageKey } = await publishFile();
      const response = await download(id);
      expect(Buffer.from(await response.arrayBuffer())).toEqual(content);
      const headers = JSON.stringify([...response.headers]);
      expect(headers).not.toContain(storageKey);
      expect(headers).not.toContain(settings.S3_BUCKET);

      expect(await deleteFile(id, token)).toBe("deleted");
      expect(await getStorage().get(storageKey)).toBeNull();
      expect((await download(id)).status).toBe(404);
    });

    it("cleans up the object and the record of an expired file", async () => {
      const { id, storageKey } = await publishFile();
      const { files } = await runCleanup(new Date(Date.now() + 25 * 60 * 60 * 1000));
      expect(files).toEqual({ deleted: 1, failed: 0 });
      expect(await getStorage().get(storageKey)).toBeNull();
      const record = await getDb().storedFile.findUniqueOrThrow({ where: { id } });
      expect(record).toMatchObject({ status: "deleted", deletedAt: expect.any(Date) });
    });
  });
});
