import { describe, expect, it } from "vitest";
import {
  calculateDraftExpiresAt,
  calculateExpiresAt,
  isAvailable,
  isOpenDraft,
} from "@/lib/expiry/expiry";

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

const at = (offsetMs: number) => new Date(NOW.getTime() + offsetMs);

describe("isAvailable", () => {
  it.each([
    ["one millisecond before expiry", at(1), "active", true],
    ["at the exact expiry time", at(0), "active", false],
    ["after expiry", at(-1), "active", false],
    ["deleted before expiry", at(1000), "deleted", false],
    ["a draft", at(1000), "draft", false],
  ] as const)("%s", (_label, expiresAt, status, expected) => {
    expect(isAvailable({ status, expiresAt }, NOW)).toBe(expected);
  });
});

describe("drafts", () => {
  it("last one hour", () => {
    expect(calculateDraftExpiresAt(NOW)).toEqual(at(60 * 60 * 1000));
  });

  it.each([
    ["before the draft expires", "draft", at(1), true],
    ["at the exact expiry time", "draft", at(0), false],
    ["without a draft expiry", "draft", null, false],
    ["once published", "active", at(1), false],
    ["once deleted", "deleted", at(1), false],
  ] as const)("are open or not %s", (_label, status, draftExpiresAt, expected) => {
    expect(isOpenDraft({ status, draftExpiresAt }, NOW)).toBe(expected);
  });
});
