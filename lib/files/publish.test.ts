import sharp from "sharp";
import { afterAll, beforeEach, expect, it, vi } from "vitest";
import { GET as processedRoute, POST as processRoute } from "@/app/api/files/[id]/process/route";
import { POST as publishRoute } from "@/app/api/files/[id]/publish/route";
import { GET } from "@/app/api/files/[id]/route";
import { getDb } from "@/lib/db/client";
import { runCleanup } from "@/lib/files/cleanup";
import { createDraft, processDraft } from "@/lib/files/drafts";
import { deleteFile } from "@/lib/files/service";
import { getStorage } from "@/lib/storage";
import { createTestApp } from "@/lib/testing/test-app";

const app = await createTestApp();
afterAll(() => app.close());

const OPTIONS = { quality: 80, resize: { width: 50, height: 50 }, removeMetadata: true };
const photo = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#c33" } })
  .withExif({ IFD0: { Make: "SecretCamera" } })
  .jpeg()
  .toBuffer();
const newDraft = () => createDraft({ name: "a.jpg", mimeType: "image/jpeg", content: photo });

type Handler = (
  request: Request,
  context: { params: Promise<{ id: string }> },
) => Promise<Response>;
const call = (handler: Handler, id: string, token: string, body: unknown) =>
  handler(
    new Request("http://localhost", {
      method: "POST",
      headers: { "x-draft-token": token },
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id }) },
  );
const process = (id: string, token: string, options: object = OPTIONS) =>
  call(processRoute, id, token, options);
const publish = (id: string, token: string, version = "processed", retentionDays = 7) =>
  call(publishRoute, id, token, { version, retentionDays });
const readProcessed = async (id: string, token?: string) => {
  const headers: Record<string, string> = token === undefined ? {} : { "x-draft-token": token };
  const context = { params: Promise.resolve({ id }) };
  const response = await processedRoute(new Request("http://localhost", { headers }), context);
  const bytes = Buffer.from(await response.arrayBuffer());
  return { status: response.status, headers: [...response.headers], bytes };
};
const download = async (id: string) => {
  const context = { params: Promise.resolve({ id }) };
  const response = await GET(new Request("http://localhost"), context);
  return { response, bytes: Buffer.from(await response.arrayBuffer()) };
};
const record = (id: string) => getDb().storedFile.findUniqueOrThrow({ where: { id } });

beforeEach(async () => {
  for (const { id } of await getDb().storedFile.findMany()) {
    await getDb().storedFile.update({ where: { id }, data: { expiresAt: new Date(0), draftExpiresAt: new Date(0) } });
  }
  await runCleanup();
  expect(app.storedKeys()).toEqual([]);
});

it("publishes the processed version and deletes the original", async () => {
  const { id, token } = await newDraft();
  const processed = await process(id, token);
  expect(await processed.json()).toMatchObject({
    outcome: "processed",
    original: { width: 100, height: 100, sizeBytes: photo.length },
    result: { width: 50, height: 50 },
  });
  expect(app.storedKeys()).toHaveLength(2);
  expect((await download(id)).response.status).toBe(404);

  const published = await publish(id, token, "processed", 1);
  const body = await published.json();
  expect(body).toMatchObject({ id, fileName: "a.jpg", viewerUrl: `http://localhost:3000/f/${id}` });
  expect(new Date(body.expiresAt).getTime() - Date.now()).toBeGreaterThan(23.9 * 60 * 60 * 1000);
  expect(JSON.stringify(body)).not.toContain(token);

  const { response, bytes } = await download(id);
  expect(response.headers.get("content-length")).toBe(String(bytes.length));
  expect((await sharp(bytes).metadata()).width).toBe(50);
  expect(bytes.includes("SecretCamera")).toBe(false);
  expect(app.storedKeys()).toEqual([(await record(id)).storageKey]);
});

it("publishes the untouched original only when asked, and deletes the processed copy", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  expect((await publish(id, token, "original")).status).toBe(200);
  expect((await download(id)).bytes.equals(photo)).toBe(true);
  expect(app.storedKeys()).toHaveLength(1);
});

it("never falls back to the original when the processed version is missing", async () => {
  const { id, token } = await newDraft();
  expect((await publish(id, token)).status).toBe(409);
  expect((await record(id)).status).toBe("draft");
});

it("keeps one processed copy when options change", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  await process(id, token, { ...OPTIONS, resize: { width: 20, height: 20 } });
  expect(app.storedKeys()).toHaveLength(2);
  await publish(id, token);
  expect((await sharp((await download(id)).bytes).metadata()).width).toBe(20);
});

it("previews the processed copy repeatedly without writing anything", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  const recordBefore = await record(id);
  const keysBefore = app.storedKeys();
  const put = vi.spyOn(getStorage(), "put");
  const remove = vi.spyOn(getStorage(), "delete");

  const first = await readProcessed(id, token);
  expect(first.status).toBe(200);
  expect((await sharp(first.bytes).metadata()).width).toBe(50);
  expect(first.bytes.includes("SecretCamera")).toBe(false);
  expect(await readProcessed(id, token)).toEqual(first);

  expect(put).not.toHaveBeenCalled();
  expect(remove).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  expect(await record(id)).toEqual(recordBefore);
  expect(app.storedKeys()).toEqual(keysBefore);

  // What was previewed is exactly what visitors get, with the same headers.
  await publish(id, token);
  const { response, bytes } = await download(id);
  expect(bytes.equals(first.bytes)).toBe(true);
  expect([...response.headers]).toEqual(first.headers);
});

it("previews the new result after the options change", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  await process(id, token, { ...OPTIONS, resize: { width: 20, height: 20 } });
  expect((await sharp((await readProcessed(id, token)).bytes).metadata()).width).toBe(20);
});

it("answers every unavailable preview with the same 404", async () => {
  const unknown = await readProcessed("A".repeat(22), "wrong");
  expect(unknown.status).toBe(404);

  const unprocessed = await newDraft();
  const [open, expired, deleted, published] = await Promise.all([1, 2, 3, 4].map(newDraft));
  for (const { id, token } of [open, expired, deleted, published]) await process(id, token);
  await getDb().storedFile.update({ where: { id: expired.id }, data: { draftExpiresAt: new Date(0) } });
  await deleteFile(deleted.id, deleted.token);
  await publish(published.id, published.token);

  for (const { id, token } of [unprocessed, expired, deleted, published]) {
    expect(await readProcessed(id, token)).toEqual(unknown);
  }
  for (const token of [undefined, "", "wrong", published.token]) {
    expect(await readProcessed(open.id, token)).toEqual(unknown);
  }
  expect(await readProcessed("../etc", open.token)).toEqual(unknown);
});

it("requires the right token and an open draft", async () => {
  const { id, token } = await newDraft();
  const other = await newDraft();
  for (const wrong of ["", "wrong", other.token]) {
    expect((await process(id, wrong)).status).toBe(404);
    expect((await publish(id, wrong, "original")).status).toBe(404);
  }
  await getDb().storedFile.update({ where: { id }, data: { draftExpiresAt: new Date(0) } });
  expect((await process(id, token)).status).toBe(404);
  expect((await publish(id, token, "original")).status).toBe(404);
});

it("publishes only once and cannot be processed afterwards", async () => {
  const { id, token } = await newDraft();
  const attempts = await Promise.all([1, 2].map(() => publish(id, token, "original")));
  expect(attempts.map(({ status }) => status).sort()).toEqual([200, 404]);
  expect((await process(id, token)).status).toBe(404);
});

it("reports invalid options and unsuitable files without changing the draft", async () => {
  const { id, token } = await newDraft();
  expect((await process(id, token, { ...OPTIONS, quality: 0 })).status).toBe(400);
  expect((await process(id, token, { ...OPTIONS, resize: { width: 999, height: 9 } })).status).toBe(422);
  const pdf = await createDraft({ name: "a.pdf", mimeType: "application/pdf", content: photo });
  expect((await process(pdf.id, pdf.token)).status).toBe(422);
  expect(app.storedKeys()).toHaveLength(2);
  expect((await record(id)).status).toBe("draft");
});

it("leaves nothing behind when a draft is deleted during processing", async () => {
  const { id, token } = await newDraft();
  await Promise.all([processDraft(id, token, OPTIONS), deleteFile(id, token)]);
  expect(app.storedKeys()).toEqual([]);
  expect((await record(id)).status).toBe("deleted");
});

it("deletes both copies of an expired draft", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  await runCleanup(new Date(Date.now() + 2 * 60 * 60 * 1000));
  expect(app.storedKeys()).toEqual([]);
});

it("lets cleanup finish when the original could not be deleted", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getStorage(), "delete").mockRejectedValueOnce(new Error("disk error"));
  expect((await publish(id, token)).status).toBe(200);
  vi.restoreAllMocks();
  expect(app.storedKeys()).toHaveLength(2);

  expect((await runCleanup()).unusedCopies).toEqual({ deleted: 1, failed: 0 });
  expect(app.storedKeys()).toEqual([(await record(id)).storageKey]);
  expect((await download(id)).response.status).toBe(200);
});

it("leaves nothing behind when a file is deleted while it is published", async () => {
  const { id, token } = await newDraft();
  await process(id, token);
  const [, outcome] = await Promise.all([publish(id, token), deleteFile(id, token)]);
  expect(outcome).toBe("deleted");
  expect((await download(id)).response.status).toBe(404);
  expect(app.storedKeys()).toEqual([]);
});
