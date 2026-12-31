import { getEnv } from "@/lib/env";
import { createLocalStorage } from "@/lib/storage/local";
import type { StorageAdapter } from "@/lib/storage/types";

let storage: StorageAdapter | undefined;

/** The S3-compatible driver will be selected here once it exists. */
export function getStorage(): StorageAdapter {
  storage ??= createLocalStorage(getEnv().STORAGE_LOCAL_DIR);
  return storage;
}
