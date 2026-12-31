import { getEnv } from "@/lib/env";
import { createLocalStorage } from "@/lib/storage/local";
import { createS3Storage } from "@/lib/storage/s3";
import type { StorageAdapter } from "@/lib/storage/types";

let storage: StorageAdapter | undefined;

/** The driver chosen by STORAGE_DRIVER. */
export function getStorage(): StorageAdapter {
  if (!storage) {
    const { s3, STORAGE_LOCAL_DIR } = getEnv();
    storage = s3 ? createS3Storage(s3) : createLocalStorage(STORAGE_LOCAL_DIR);
  }
  return storage;
}
