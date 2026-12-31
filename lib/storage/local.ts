import { mkdir, open, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import type { StorageAdapter } from "@/lib/storage/types";

const SAFE_KEY = /^[A-Za-z0-9_-]{16,64}$/;

function isNotFound(error: unknown): boolean {
  return error instanceof Error && "code" in error && error.code === "ENOENT";
}

export function createLocalStorage(directory: string): StorageAdapter {
  const root = path.resolve(/* turbopackIgnore: true */ directory);

  function resolveKey(key: string): string {
    // Rejecting separators and dots makes path traversal impossible.
    if (!SAFE_KEY.test(key)) throw new Error("Invalid storage key");
    return path.join(root, key);
  }

  return {
    async put(key, content) {
      const target = resolveKey(key);
      await mkdir(root, { recursive: true });
      try {
        await writeFile(target, content, { flag: "wx" });
      } catch (error) {
        // Do not leave a partial file, but never remove one that already existed.
        const alreadyExists = error instanceof Error && "code" in error && error.code === "EEXIST";
        if (!alreadyExists) await rm(target, { force: true });
        throw error;
      }
    },

    async get(key) {
      try {
        // Opening first reports a missing file before any response is sent.
        const handle = await open(resolveKey(key), "r");
        return Readable.toWeb(handle.createReadStream()) as ReadableStream<Uint8Array>;
      } catch (error) {
        if (isNotFound(error)) return null;
        throw error;
      }
    },

    async delete(key) {
      await rm(resolveKey(key), { force: true });
    },
  };
}
