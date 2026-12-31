/** Implemented by each storage driver. Keys are internal and never sent to clients. */
export interface StorageAdapter {
  put(key: string, content: Uint8Array): Promise<void>;
  /** Resolves to null when nothing is stored under the key. */
  get(key: string): Promise<ReadableStream<Uint8Array> | null>;
  /** Succeeds when the key is already gone, so it can be retried safely. */
  delete(key: string): Promise<void>;
}
