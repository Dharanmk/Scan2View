import { z } from "zod";
import { MAX_QUALITY } from "@/lib/processing/options";
import { RETENTION_DAYS } from "@/lib/validation/upload-policy";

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
});

const sideSchema = z.int({ error: "Width and height must be whole numbers." }).min(1, {
  error: "Width and height must be at least 1.",
});

export const processRequestSchema = z.object({
  quality: z
    .int({ error: "Quality must be a whole number." })
    .min(1, { error: "Quality must be at least 1." })
    .max(MAX_QUALITY, { error: `Quality must be at most ${MAX_QUALITY}.` }),
  resize: z.object({ width: sideSchema, height: sideSchema }).nullable(),
  removeMetadata: z.boolean(),
});

export const publishRequestSchema = z.object({
  retentionDays: z.literal(RETENTION_DAYS, { error: "Choose 1, 7, or 30 days." }),
  /** Always explicit, so an original is never published by accident. */
  version: z.enum(["original", "processed"]),
});
