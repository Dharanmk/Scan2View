import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { GET as processedRoute } from "@/app/api/files/[id]/process/route";
import { GET } from "@/app/api/files/[id]/route";
import { getDb } from "@/lib/db/client";
import { createDraft, publishDraft } from "@/lib/files/drafts";
import { enforceDownloadLimit, enforceUploadLimit } from "@/lib/rate-limit/upload-limit";
import { getStorage } from "@/lib/storage";
import { createTestApp } from "@/lib/testing/test-app";

const app = await createTestApp({
  UPLOAD_RATE_LIMIT_MAX: "1",
  DOWNLOAD_RATE_LIMIT_MAX: "2",
  DOWNLOAD_RATE_LIMIT_WINDOW_SECONDS: "60",
  TRUSTED_CLIENT_IP_HEADER: "cf-connecting-ip",
});
afterAll(() => app.close());

// Only Date is faked: file and database access need real timers.
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

const UNKNOWN_ID = "A".repeat(22);
const from = (address: string) => ({ "cf-connecting-ip": address });
const download = (id: string, headers: Record<string, string>) =>
  GET(new Request("http://localhost", { headers }), { params: Promise.resolve({ id }) });

it("allows downloads up to the limit, then returns 429 until the window resets", async () => {
  const content = Buffer.from("%PDF-1.7");
  const { id, token } = await createDraft({ name: "a.pdf", mimeType: "application/pdf", content });
  await publishDraft(id, token, { retentionDays: 1, version: "original" });
  const read = vi.spyOn(getStorage(), "get");
  const visitor = from("203.0.113.1");

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const response = await download(id, visitor);
    expect(response.status).toBe(200);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(content);
  }

  vi.setSystemTime(Date.now() + 15_000);
  const refused = await download(id, visitor);
  expect(refused.status).toBe(429);
  expect(refused.headers.get("retry-after")).toBe("45");
  expect(await refused.json()).toEqual({ error: "Too many downloads. Try again in 1 minute." });
  expect(read).toHaveBeenCalledTimes(2);

  const other = await download(id, from("203.0.113.2"));
  expect(other.status).toBe(200);
  await other.body?.cancel();

  vi.setSystemTime(Date.now() + 45_000);
  const later = await download(id, visitor);
  expect(later.status).toBe(200);
  await later.body?.cancel();
});

it("counts requests for unknown files, and ignores a forged X-Forwarded-For", async () => {
  const statuses = [];
  for (const address of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
    statuses.push((await download(UNKNOWN_ID, { "x-forwarded-for": address })).status);
  }
  expect(statuses).toEqual([404, 404, 429]);
});

it("counts previews of the processed image as downloads, and refuses them before reading", async () => {
  const visitor = from("203.0.113.4");
  const context = { params: Promise.resolve({ id: UNKNOWN_ID }) };
  const preview = () => processedRoute(new Request("http://localhost", { headers: visitor }), context);
  expect((await preview()).status).toBe(404);
  expect((await download(UNKNOWN_ID, visitor)).status).toBe(404);

  const lookup = vi.spyOn(getDb().storedFile, "findUnique");
  const refused = await preview();
  expect(refused.status).toBe(429);
  expect(Number(refused.headers.get("retry-after"))).toBeGreaterThan(0);
  expect(lookup).not.toHaveBeenCalled();
});

it("keeps upload and download counts apart, even with very many visitors", async () => {
  const visitor = new Headers(from("203.0.113.3"));
  expect(await enforceUploadLimit(visitor)).toBeNull();
  expect((await download(UNKNOWN_ID, Object.fromEntries(visitor))).status).toBe(404);

  // More visitors than the memory store holds.
  for (let index = 0; index < 10_001; index += 1) {
    await enforceDownloadLimit(new Headers(from(`10.0.${index >> 8}.${index & 255}`)));
  }
  expect((await enforceUploadLimit(visitor))?.status).toBe(429);
});
