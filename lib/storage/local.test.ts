import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";
import { createLocalStorage } from "@/lib/storage/local";

const KEY = "abcdefghijklmnopqrstuv";
let directory: string;

beforeEach(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "scan2view-"));
});
afterEach(() => rm(directory, { recursive: true }));

it("stores, reads, and deletes a file", async () => {
  const storage = createLocalStorage(path.join(directory, "nested"));
  await storage.put(KEY, new TextEncoder().encode("hello"));
  expect(await new Response(await storage.get(KEY)).text()).toBe("hello");
  await storage.delete(KEY);
  expect(await storage.get(KEY)).toBeNull();
  await expect(storage.delete(KEY)).resolves.toBeUndefined();
});

it("never overwrites an existing file", async () => {
  const storage = createLocalStorage(directory);
  await storage.put(KEY, new TextEncoder().encode("first"));
  await expect(storage.put(KEY, new TextEncoder().encode("second"))).rejects.toThrow();
  expect(await new Response(await storage.get(KEY)).text()).toBe("first");
});

it("refuses keys that could leave the directory", async () => {
  const storage = createLocalStorage(directory);
  await expect(storage.put("../../outside-the-root", new Uint8Array(1))).rejects.toThrow("Invalid");
  await expect(storage.get("..\\..\\outside-the-root")).rejects.toThrow("Invalid");
  expect(await readdir(directory)).toEqual([]);
});
