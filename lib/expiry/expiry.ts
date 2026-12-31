import type { RetentionDays } from "@/lib/validation/upload-policy";

const DAY_MS = 24 * 60 * 60 * 1000;

export function calculateExpiresAt(retentionDays: RetentionDays, from: Date): Date {
  return new Date(from.getTime() + retentionDays * DAY_MS);
}

/** A file stops being available at the exact moment it expires. */
export function isAvailable(
  file: { expiresAt: Date; deletedAt: Date | null },
  now: Date,
): boolean {
  return file.deletedAt === null && file.expiresAt.getTime() > now.getTime();
}
