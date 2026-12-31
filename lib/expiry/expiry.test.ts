import { describe, expect, it } from "vitest";
import { calculateExpiresAt, isAvailable } from "@/lib/expiry/expiry";

const NOW = new Date("2026-02-28T12:00:00.000Z");

describe("calculateExpiresAt", () => {
  it.each([
    [1, "2026-03-01T12:00:00.000Z"],
    [7, "2026-03-07T12:00:00.000Z"],
    [30, "2026-03-30T12:00:00.000Z"],
  ] as const)("adds %i day(s)", (days, expected) => {
    expect(calculateExpiresAt(days, NOW).toISOString()).toBe(expected);
  });
});

describe("isAvailable", () => {
  const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

  it.each([
    ["one millisecond before expiry", at(1), null, true],
    ["at the exact expiry time", at(0), null, false],
    ["after expiry", at(-1), null, false],
    ["deleted before expiry", at(1000), at(-1000), false],
  ])("%s", (_label, expiresAt, deletedAt, expected) => {
    expect(isAvailable({ expiresAt, deletedAt }, NOW)).toBe(expected);
  });
});
