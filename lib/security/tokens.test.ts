import { describe, expect, it } from "vitest";
import {
  generateDeleteToken,
  generateId,
  hashToken,
  isValidId,
  tokenMatchesHash,
} from "@/lib/security/tokens";

describe("tokens", () => {
  it("creates unique IDs that carry 128 bits", () => {
    const ids = Array.from({ length: 1000 }, generateId);
    expect(new Set(ids).size).toBe(1000);
    expect(ids.every((id) => isValidId(id) && Buffer.from(id, "base64url").length === 16)).toBe(true);
  });

  it.each(["", "short", "../../../../etc/passwd", "a".repeat(23), `${"a".repeat(21)}/`])(
    "rejects the ID %j",
    (id) => {
      expect(isValidId(id)).toBe(false);
    },
  );

  it("matches only the original delete token and does not store it", () => {
    const token = generateDeleteToken();
    const hash = hashToken(token);
    expect(hash).not.toContain(token);
    expect(tokenMatchesHash(token, hash)).toBe(true);
    expect(tokenMatchesHash(generateDeleteToken(), hash)).toBe(false);
    expect(tokenMatchesHash("", hash)).toBe(false);
  });
});
