import type { Dimensions } from "@/lib/processing/dimensions";

/** Shared by the browser and the server, so it must not import server code. */

export const MAX_QUALITY = 100;

const PROCESSABLE_MIME_TYPES = ["image/png", "image/jpeg", "image/webp"] as const;
export type ProcessableMimeType = (typeof PROCESSABLE_MIME_TYPES)[number];

export function isProcessable(mimeType: string): mimeType is ProcessableMimeType {
  return PROCESSABLE_MIME_TYPES.some((candidate) => candidate === mimeType);
}

/**
 * PNG defaults to lossless: any lower value limits it to 256 colors, which
 * causes visible banding in drawings and gradients.
 */
export function defaultQuality(mimeType: ProcessableMimeType): number {
  return mimeType === "image/png" ? MAX_QUALITY : 90;
}

export interface ImageOptions {
  quality: number;
  /** Exact output size, or null to keep the original size. */
  resize: Dimensions | null;
  removeMetadata: boolean;
}

export interface ImageVersion extends Dimensions {
  sizeBytes: number;
}

/** Response of POST /api/files/[id]/process. */
export type ProcessResult =
  | { outcome: "processed"; original: ImageVersion; result: ImageVersion }
  | { outcome: "unchanged"; reason: "animated" | "not-smaller"; original: ImageVersion };
