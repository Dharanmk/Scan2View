import { afterAll, afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/api/files/route";
import { createTestApp } from "@/lib/testing/test-app";

const app = createTestApp({
  UPLOAD_RATE_LIMIT_MAX: "2",
  UPLOAD_RATE_LIMIT_WINDOW_SECONDS: "60",
  TRUSTED_CLIENT_IP_HEADER: "cf-connecting-ip",
});
afterAll(() => app.close());

// Only Date is faked: file and database access need real timers.
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"] }));
afterEach(() => void vi.useRealTimers());

function upload(headers: Record<string, string>): Promise<Response> {
  const body = new FormData();
  body.set("file", new File(["%PDF-1.7"], "plan.pdf"));
  body.set("retentionDays", "7");
  return POST(new Request("http://localhost/api/files", { method: "POST", body, headers }));
}

it("allows uploads up to the limit, then returns 429 until the window resets", async () => {
  const visitor = { "cf-connecting-ip": "203.0.113.1" };
  expect((await upload(visitor)).status).toBe(201);
  expect((await upload(visitor)).status).toBe(201);
  const stored = app.storedKeys().length;

  vi.setSystemTime(Date.now() + 15_000);
  const refused = await upload(visitor);
  expect(refused.status).toBe(429);
  expect(refused.headers.get("retry-after")).toBe("45");
  expect(await refused.json()).toEqual({ error: "Too many uploads. Try again in 1 minute." });
  expect(app.storedKeys()).toHaveLength(stored);

  expect((await upload({ "cf-connecting-ip": "203.0.113.2" })).status).toBe(201);

  vi.setSystemTime(Date.now() + 45_000);
  expect((await upload(visitor)).status).toBe(201);
});

it("cannot be avoided by forging X-Forwarded-For or omitting the trusted header", async () => {
  const statuses = [];
  for (const address of ["198.51.100.1", "198.51.100.2", "198.51.100.3"]) {
    statuses.push((await upload({ "x-forwarded-for": address })).status);
  }
  expect(statuses).toEqual([201, 201, 429]);
});
