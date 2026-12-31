import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as cleanupRoute } from "@/app/api/cleanup/route";
import { DELETE, GET } from "@/app/api/files/[id]/route";
import { getDb } from "@/lib/db/client";
import { cleanUpExpiredDrafts, runCleanup } from "@/lib/files/cleanup";
import { createDraft, publishDraft } from "@/lib/files/drafts";
import { findAvailableFile } from "@/lib/files/service";
import { getStorage } from "@/lib/storage";
import { createTestApp } from "@/lib/testing/test-app";

const CLEANUP_TOKEN = "test-cleanup-token-0123456789abcdef";
const app = await createTestApp({ CLEANUP_TOKEN });
afterAll(() => app.close());

const HOUR_MS = 60 * 60 * 1000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR_MS);
const NOTHING = { deleted: 0, failed: 0 };
const file = { name: "plan.pdf", mimeType: "application/pdf", content: Buffer.from("%PDF-1.7") };

const context = (id: string) => ({ params: Promise.resolve({ id }) });
const fetchFile = (id: string, headers: Record<string, string> = {}) =>
  GET(new Request(`http://localhost/api/files/${id}`, { headers }), context(id));
const record = (id: string) => getDb().storedFile.findUniqueOrThrow({ where: { id } });

beforeEach(async () => {
  for (const { storageKey } of await getDb().storedFile.findMany()) {
    await getStorage().delete(storageKey);
  }
  await getDb().storedFile.deleteMany();
});

it.each(["application/pdf", "image/svg+xml", "model/stl", "model/step"])(
  "always sends %s as a sandboxed download",
  async (mimeType) => {
    const { id, token } = await createDraft({ ...file, mimeType });
    const { headers } = await fetchFile(id, { "x-draft-token": token });
    expect(headers.get("content-type")).toBe(mimeType);
    expect(headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(headers.get("x-content-type-options")).toBe("nosniff");
    expect(headers.get("content-security-policy")).toMatch(/default-src 'none'.*frame-ancestors 'none'; sandbox/);
  },
);

it("answers a wrong delete token exactly like an unknown ID, and deletes nothing", async () => {
  const remove = async (id: string, token: string) => {
    const headers = { "x-delete-token": token };
    const response = await DELETE(new Request("http://localhost", { method: "DELETE", headers }), context(id));
    return { status: response.status, headers: [...response.headers], body: await response.text() };
  };
  const unknown = await remove("A".repeat(22), "wrong");
  expect(unknown.status).toBe(404);

  const [draft, active, expired, deleted] = await Promise.all([1, 2, 3, 4].map(() => createDraft(file)));
  for (const { id, token } of [active, expired, deleted]) {
    await publishDraft(id, token, { retentionDays: 1, version: "original" });
  }
  await getDb().storedFile.update({ where: { id: expired.id }, data: { expiresAt: new Date(0) } });
  expect((await remove(deleted.id, deleted.token)).status).toBe(204);

  for (const { id } of [draft, active, expired, deleted]) {
    expect(await remove(id, "wrong")).toEqual(unknown);
  }
  expect((await fetchFile(active.id)).status).toBe(200);
  expect((await record(draft.id)).status).toBe("draft");
});

describe("draft access", () => {
  it("serves a draft only with its own token", async () => {
    const draft = await createDraft(file);
    const other = await createDraft(file);

    for (const token of [undefined, "wrong", other.token]) {
      const response = await fetchFile(draft.id, token ? { "x-draft-token": token } : {});
      expect(response.status).toBe(404);
      expect(await response.text()).not.toContain("%PDF");
    }
    const allowed = await fetchFile(draft.id, { "x-draft-token": draft.token });
    expect(allowed.status).toBe(200);
    expect(await allowed.text()).toBe("%PDF-1.7");
  });

  it("answers for a locked draft exactly as for an unknown file", async () => {
    const { id } = await createDraft(file);
    const [locked, unknown] = [await fetchFile(id), await fetchFile("A".repeat(22))];
    expect(locked.status).toBe(unknown.status);
    expect(await locked.text()).toBe(await unknown.text());
  });

  it("never offers a draft to the viewer page", async () => {
    expect(await findAvailableFile((await createDraft(file)).id)).toBeNull();
  });

  it("refuses an expired draft even with its token", async () => {
    const draft = await createDraft(file);
    await getDb().storedFile.update({ where: { id: draft.id }, data: { draftExpiresAt: inHours(-1) } });
    expect((await fetchFile(draft.id, { "x-draft-token": draft.token })).status).toBe(404);
  });

  it("lets the uploader delete a draft", async () => {
    const draft = await createDraft(file);
    const request = new Request("http://localhost", {
      method: "DELETE",
      headers: { "x-delete-token": draft.token },
    });
    expect((await DELETE(request, context(draft.id))).status).toBe(204);
    expect((await record(draft.id)).status).toBe("deleted");
    expect(app.storedKeys()).toEqual([]);
  });
});

describe("cleanup", () => {
  it("keeps a draft for one hour, then deletes its file and marks the record", async () => {
    const { id } = await createDraft(file);
    expect(await cleanUpExpiredDrafts(inHours(0.99))).toEqual(NOTHING);
    expect((await record(id)).status).toBe("draft");
    expect(app.storedKeys()).toHaveLength(1);

    expect(await cleanUpExpiredDrafts(inHours(1.01))).toEqual({ deleted: 1, failed: 0 });
    expect(await record(id)).toMatchObject({ status: "deleted", deletedAt: expect.any(Date) });
    expect(app.storedKeys()).toEqual([]);
  });

  it("does nothing the second time and skips deleted records", async () => {
    const { id } = await createDraft(file);
    await runCleanup(inHours(2));
    const { deletedAt } = await record(id);

    expect(await runCleanup(inHours(3))).toEqual({
      drafts: NOTHING,
      files: NOTHING,
      unusedCopies: NOTHING,
    });
    expect((await record(id)).deletedAt).toEqual(deletedAt);
  });

  it("survives two runs at the same time", async () => {
    await Promise.all(Array.from({ length: 5 }, () => createDraft(file)));
    const runs = await Promise.all([runCleanup(inHours(2)), runCleanup(inHours(2))]);
    expect(runs.map((run) => run.drafts.failed)).toEqual([0, 0]);
    expect(app.storedKeys()).toEqual([]);
  });

  it("deletes published files only after their retention period", async () => {
    const { id, token } = await createDraft(file);
    await publishDraft(id, token, { retentionDays: 1, version: "original" });
    expect((await runCleanup(inHours(23))).files).toEqual(NOTHING);
    expect((await fetchFile(id)).status).toBe(200);
    expect((await runCleanup(inHours(25))).files).toEqual({ deleted: 1, failed: 0 });
    expect((await fetchFile(id)).status).toBe(404);
  });

  it("continues after a failure and retries that file on the next run", async () => {
    await createDraft(file);
    await createDraft(file);
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.spyOn(getStorage(), "delete").mockRejectedValueOnce(new Error("disk error"));

    expect(await cleanUpExpiredDrafts(inHours(2))).toEqual({ deleted: 1, failed: 1 });
    expect(app.storedKeys()).toHaveLength(1);
    expect(await cleanUpExpiredDrafts(inHours(2))).toEqual({ deleted: 1, failed: 0 });
    expect(app.storedKeys()).toEqual([]);
    vi.restoreAllMocks();
  });

  it("works through more than one batch", async () => {
    const template = await record((await createDraft(file)).id);
    await getDb().storedFile.createMany({
      data: Array.from({ length: 250 }, (_, index) => {
        const id = String(index).padStart(22, "0");
        return { ...template, id, storageKey: id };
      }),
    });
    expect(await cleanUpExpiredDrafts(inHours(2))).toEqual({ deleted: 251, failed: 0 });
  });
});

describe("POST /api/cleanup", () => {
  const call = (authorization?: string) =>
    cleanupRoute(
      new Request("http://localhost/api/cleanup", {
        method: "POST",
        headers: authorization ? { authorization } : {},
      }),
    );

  it.each([undefined, "Bearer wrong", CLEANUP_TOKEN, `Basic ${CLEANUP_TOKEN}`])(
    "refuses %j and deletes nothing",
    async (authorization) => {
      const { id } = await createDraft(file);
      await getDb().storedFile.update({ where: { id }, data: { draftExpiresAt: inHours(-1) } });
      expect((await call(authorization)).status).toBe(401);
      expect((await record(id)).status).toBe("draft");
    },
  );

  it("cleans up with the right token", async () => {
    const { id } = await createDraft(file);
    await getDb().storedFile.update({ where: { id }, data: { draftExpiresAt: inHours(-1) } });
    const response = await call(`Bearer ${CLEANUP_TOKEN}`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ drafts: { deleted: 1, failed: 0 } });
  });
});
