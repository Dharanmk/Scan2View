import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const PUBLIC_ID_PATTERN = /^[A-Za-z0-9_-]{22}$/;

/** 128 random bits, encoded as 22 URL-safe characters. */
export function generateId(): string {
  return randomBytes(16).toString("base64url");
}

export function isValidId(value: string): boolean {
  return PUBLIC_ID_PATTERN.test(value);
}

/** 256 random bits. Unsalted SHA-256 is enough because the input is not guessable. */
export function generateDeleteToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

export function tokenMatchesHash(token: string, expectedHash: string): boolean {
  const actual = Buffer.from(hashToken(token), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
