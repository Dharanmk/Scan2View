import type { RetentionDays } from "@/lib/validation/upload-policy";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;
const DRAFT_LIFETIME_MS = HOUR_MS;

type Status = "draft" | "active" | "deleted";

export function calculateExpiresAt(retentionDays: RetentionDays, from: Date): Date {
  return new Date(from.getTime() + retentionDays * DAY_MS);
}

export function calculateDraftExpiresAt(from: Date): Date {
  return new Date(from.getTime() + DRAFT_LIFETIME_MS);
}

/** A published file stops being available at the exact moment it expires. */
export function isAvailable(
  file: { status: Status; expiresAt: Date },
  now: Date,
): boolean {
  return file.status === "active" && file.expiresAt.getTime() > now.getTime();
}

export function isOpenDraft(
  file: { status: Status; draftExpiresAt: Date | null },
  now: Date,
): boolean {
  return (
    file.status === "draft" &&
    file.draftExpiresAt !== null &&
    file.draftExpiresAt.getTime() > now.getTime()
  );
}
