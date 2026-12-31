import { mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { testStorageContract } from "@/lib/storage/contract";
import { createLocalStorage } from "@/lib/storage/local";

let directory: string;

beforeAll(async () => {
  directory = await mkdtemp(path.join(tmpdir(), "scan2view-"));
});
afterAll(() => rm(directory, { recursive: true }));

describe("local storage", () => {
  testStorageContract(() => createLocalStorage(path.join(directory, "nested")));
});

it("refuses keys that could leave the directory", async () => {
  const root = path.join(directory, "keys");
  const storage = createLocalStorage(root);
  await expect(storage.put("../../outside-the-root", new Uint8Array(1))).rejects.toThrow("Invalid");
  await expect(storage.get("..\\..\\outside-the-root")).rejects.toThrow("Invalid");
  await expect(readdir(root)).rejects.toThrow("ENOENT");
});
