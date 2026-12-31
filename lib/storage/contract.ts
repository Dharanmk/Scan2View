import { afterEach, expect, it } from "vitest";
import { generateId } from "@/lib/security/tokens";
import type { StorageAdapter } from "@/lib/storage/types";

const encode = (text: string) => new TextEncoder().encode(text);

/** The behavior every storage driver must have. Removes everything it stores. */
export function testStorageContract(getStorage: () => StorageAdapter) {
  const keys: string[] = [];
  const newKey = () => {
    const key = generateId();
    keys.push(key);
    return key;
  };
  const read = async (key: string) => {
    const stream = await getStorage().get(key);
    return stream && new Response(stream).text();
  };

  afterEach(async () => {
    for (const key of keys.splice(0)) await getStorage().delete(key);
  });

  it("stores, reads, and deletes a file", async () => {
    const key = newKey();
    await getStorage().put(key, encode("hello"));
    expect(await read(key)).toBe("hello");
    await getStorage().delete(key);
    expect(await read(key)).toBeNull();
  });

  it("returns null for a missing file, and can delete it again", async () => {
    const key = newKey();
    expect(await getStorage().get(key)).toBeNull();
    await expect(getStorage().delete(key)).resolves.toBeUndefined();
  });

  it("never overwrites an existing file", async () => {
    const key = newKey();
    await getStorage().put(key, encode("first"));
    await expect(getStorage().put(key, encode("second"))).rejects.toThrow();
    expect(await read(key)).toBe("first");
  });
}
