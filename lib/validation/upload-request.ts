import { z } from "zod";
import { RETENTION_DAYS, type RetentionDays } from "@/lib/validation/upload-policy";

const MAX_NAME_LENGTH = 255;

/** Drops any path, plus control and invisible characters that could disguise the name. */
export function sanitizeFileName(name: string): string {
  const baseName = name.split(/[/\\]/).at(-1) ?? "";
  return baseName.toWellFormed().replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/gu, "").trim();
}

export const uploadRequestSchema = z.object({
  file: z
    .instanceof(File, { error: "Choose a file to upload." })
    .refine((file) => file.name.length <= MAX_NAME_LENGTH, {
      error: `The file name is longer than ${MAX_NAME_LENGTH} characters.`,
    }),
  retentionDays: z
    .enum(RETENTION_DAYS.map(String), { error: "Choose 1, 7, or 30 days." })
    .transform((value) => Number(value) as RetentionDays),
});
