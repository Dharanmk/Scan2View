import { type Dimensions, isSameSize } from "@/lib/processing/dimensions";
import { defaultQuality, type ImageOptions, type ProcessableMimeType } from "@/lib/processing/options";

/** What the options panel shows. A side is null while its input is empty. */
export interface ImageSettings {
  quality: number;
  width: number | null;
  height: number | null;
  isAspectLocked: boolean;
  removeMetadata: boolean;
}

export function defaultImageSettings(mimeType: ProcessableMimeType): ImageSettings {
  return {
    quality: defaultQuality(mimeType),
    width: null,
    height: null,
    isAspectLocked: true,
    removeMetadata: true,
  };
}

/** Returns null when the size is incomplete. Without known dimensions the size is kept. */
export function toImageOptions(
  settings: ImageSettings,
  original: Dimensions | null,
): ImageOptions | null {
  const { quality, removeMetadata, width, height } = settings;
  if (!original) return { quality, removeMetadata, resize: null };
  if (!width || !height) return null;
  const size = { width, height };
  return { quality, removeMetadata, resize: isSameSize(size, original) ? null : size };
}

/** Reads the displayed size in the browser. Resolves to null if it cannot decode the image. */
export function readImageDimensions(file: File): Promise<Dimensions | null> {
  const url = URL.createObjectURL(file);
  return new Promise<Dimensions | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = url;
  }).finally(() => URL.revokeObjectURL(url));
}
