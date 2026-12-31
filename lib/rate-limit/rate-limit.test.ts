import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clientIpFromHeaders } from "@/lib/rate-limit/client-ip";
import { MemoryRateLimitStore } from "@/lib/rate-limit/memory-store";

describe("MemoryRateLimitStore", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("counts within a fixed window and starts over when it ends", async () => {
    const store = new MemoryRateLimitStore();
    const first = await store.increment("a", 1000);
    vi.advanceTimersByTime(999);
    // The end does not move with later attempts.
    expect(await store.increment("a", 1000)).toEqual({ count: 2, resetsAt: first.resetsAt });
    vi.advanceTimersByTime(1);
    expect((await store.increment("a", 1000)).count).toBe(1);
  });

  it("keeps keys apart and resets only the given key", async () => {
    const store = new MemoryRateLimitStore();
    await store.increment("a", 1000);
    await store.increment("b", 1000);
    await store.reset("a");
    expect((await store.increment("a", 1000)).count).toBe(1);
    expect((await store.increment("b", 1000)).count).toBe(2);
  });

  it("drops ended windows first, then the oldest, when full", async () => {
    const store = new MemoryRateLimitStore(2);
    await store.increment("ended", 10);
    await store.increment("kept", 1000);
    vi.advanceTimersByTime(10);
    await store.increment("new", 1000);
    expect((await store.increment("kept", 1000)).count).toBe(2);
    await store.increment("newer", 1000);
    expect((await store.increment("new", 1000)).count).toBe(2);
    expect((await store.increment("kept", 1000)).count).toBe(1);
  });
});

describe("clientIpFromHeaders", () => {
  const read = (value: string) => clientIpFromHeaders(new Headers({ "x-real-ip": value }), "x-real-ip");

  it("ignores every header except the trusted one", () => {
    const headers = new Headers({ "x-forwarded-for": "1.1.1.1", "x-real-ip": "2.2.2.2" });
    expect(clientIpFromHeaders(headers, undefined)).toBeNull();
    expect(clientIpFromHeaders(headers, "cf-connecting-ip")).toBeNull();
    expect(clientIpFromHeaders(headers, "x-real-ip")).toBe("2.2.2.2");
  });

  it.each(["", "not-an-ip", "1.1.1.1, 2.2.2.2", "1.1.1.1:80", "fe80::1%eth0"])("rejects %j", (value) => {
    expect(read(value)).toBeNull();
  });

  it.each([
    ["203.0.113.9", "203.0.113.9"],
    ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2::/64"],
    ["2001:DB8:1:2::9", "2001:db8:1:2::/64"],
    ["2001:db8::1", "2001:db8:0:0::/64"],
    ["::1", "0:0:0:0::/64"],
    ["::ffff:203.0.113.9", "203.0.113.9"],
  ])("maps %s to %s", (value, expected) => {
    expect(read(value)).toBe(expected);
  });
});
