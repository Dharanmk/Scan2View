import { ACCEPTED_EXTENSIONS, formatFromFileName } from "@/lib/validation/file-formats";

/** Upload rules shared by the browser form and the server. */

export const MAX_UPLOAD_MB = 25;
export const MAX_UPLOAD_BYTES = MAX_UPLOAD_MB * 1024 * 1024;

export const RETENTION_DAYS = [1, 7, 30] as const;
export type RetentionDays = (typeof RETENTION_DAYS)[number];
export const DEFAULT_RETENTION_DAYS: RetentionDays = 7;

export const FILE_INPUT_ACCEPT = ACCEPTED_EXTENSIONS.join(",");

/**
 * Checks the name and size only. The browser uses it for quick feedback; the
 * server repeats it and then inspects the content.
 * Returns a message for the user, or null when the file looks acceptable.
 */
export function precheckFile(file: { name: string; size: number }): string | null {
  if (!formatFromFileName(file.name)) {
    return "This file type is not supported. Choose one of the accepted types.";
  }
  if (file.size === 0) return "This file is empty. Choose another file.";
  if (file.size > MAX_UPLOAD_BYTES) {
    return `This file is larger than ${MAX_UPLOAD_MB} MB. Choose a smaller file.`;
  }
  return null;
}
