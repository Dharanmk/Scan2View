import sharp, { type Metadata, type Sharp } from "sharp";
import { isSameSize } from "@/lib/processing/dimensions";
import {
  type ImageOptions,
  type ImageVersion,
  MAX_QUALITY,
  type ProcessableMimeType,
} from "@/lib/processing/options";
import { MAX_UPLOAD_BYTES, MAX_UPLOAD_MB } from "@/lib/validation/upload-policy";

// Each upload is processed once or twice, so caching would only hold memory.
sharp.cache(false);

const MEGAPIXEL = 1_000_000;

/**
 * The pixel limits are what really bound the processing time: at these sizes,
 * detailed test images took at most about 7 seconds. The timeout is only a
 * backstop, because the encoders cannot be interrupted once they are writing.
 */
export const IMAGE_LIMITS = {
  maxPixels: 50 * MEGAPIXEL,
  /** The largest side WEBP supports; applied to every format for simplicity. */
  maxSide: 16_383,
  /** PNG color reduction is by far the slowest step, so it gets a lower limit. */
  maxReducedPngPixels: 24 * MEGAPIXEL,
  timeoutSeconds: 10,
};

/** The message is shown to the user. */
export class ImageProcessingError extends Error {}

export type ImageOutcome =
  | { outcome: "processed"; original: ImageVersion; result: ImageVersion; content: Buffer }
  | { outcome: "unchanged"; reason: "animated" | "not-smaller"; original: ImageVersion };

function isAnimated(content: Buffer, metadata: Metadata): boolean {
  if ((metadata.pages ?? 1) > 1) return true;
  // An animated PNG declares an acTL chunk before its image data. The decoder
  // does not report it and would silently keep only the first frame.
  const animationControl = content.indexOf("acTL");
  return (
    metadata.format === "png" &&
    animationControl !== -1 &&
    animationControl < content.indexOf("IDAT")
  );
}

async function readMetadata(content: Buffer): Promise<Metadata> {
  try {
    // Reads the header only; the size check below runs before any decoding.
    return await sharp(content, { limitInputPixels: false }).metadata();
  } catch {
    throw new ImageProcessingError("This image is damaged and could not be read.");
  }
}

function encode(image: Sharp, mimeType: ProcessableMimeType, quality: number): Sharp {
  switch (mimeType) {
    case "image/jpeg":
      return image.jpeg({ quality, mozjpeg: true });
    case "image/webp":
      // Higher effort takes several times longer for about 2% smaller files.
      return image.webp({ quality, effort: 2 });
    case "image/png":
      return quality === MAX_QUALITY
        ? image.png({ compressionLevel: 9 })
        : image.png({ palette: true, quality, effort: 1 });
  }
}

/** Re-encodes an image in its own format. Never enlarges it. */
export async function processImage(
  content: Buffer,
  mimeType: ProcessableMimeType,
  options: ImageOptions,
  limits = IMAGE_LIMITS,
): Promise<ImageOutcome> {
  const metadata = await readMetadata(content);
  // Sizes as displayed, after applying the rotation stored by cameras.
  const { width, height } = metadata.autoOrient;
  if (Math.max(width, height) > limits.maxSide || width * height > limits.maxPixels) {
    throw new ImageProcessingError(
      `This image is too large to process. The limit is ${limits.maxPixels / MEGAPIXEL} megapixels and ${limits.maxSide} pixels per side.`,
    );
  }

  const original: ImageVersion = { width, height, sizeBytes: content.byteLength };
  if (isAnimated(content, metadata)) return { outcome: "unchanged", reason: "animated", original };

  const target = options.resize ?? original;
  if (target.width > width || target.height > height) {
    throw new ImageProcessingError("The new size cannot be larger than the original.");
  }
  if (
    mimeType === "image/png" &&
    options.quality < MAX_QUALITY &&
    target.width * target.height > limits.maxReducedPngPixels
  ) {
    throw new ImageProcessingError(
      `PNG quality below ${MAX_QUALITY} works up to ${limits.maxReducedPngPixels / MEGAPIXEL} megapixels. Choose a smaller size, or set the quality to ${MAX_QUALITY}.`,
    );
  }

  const isResized = !isSameSize(target, original);
  let image = sharp(content, { limitInputPixels: limits.maxPixels }).autoOrient();
  if (isResized) image = image.resize({ width: target.width, height: target.height, fit: "fill" });
  // Without this call sharp drops all metadata and converts colors to sRGB.
  if (!options.removeMetadata) image = image.keepMetadata();

  let output: Buffer;
  try {
    output = await encode(image, mimeType, options.quality)
      .timeout({ seconds: limits.timeoutSeconds })
      .toBuffer();
  } catch (error) {
    const isTimeout = error instanceof Error && error.message.includes("timeout");
    throw new ImageProcessingError(
      isTimeout
        ? "This image took too long to process. Choose a smaller size."
        : "This image is damaged or could not be processed.",
      { cause: error },
    );
  }

  // The original may only stand in when the user asked for nothing but a smaller
  // file. Otherwise it could reveal metadata the user wanted removed.
  if (!isResized && !options.removeMetadata && output.byteLength >= content.byteLength) {
    return { outcome: "unchanged", reason: "not-smaller", original };
  }
  if (output.byteLength > MAX_UPLOAD_BYTES) {
    throw new ImageProcessingError(
      `The new file would be larger than ${MAX_UPLOAD_MB} MB. Lower the quality or choose a smaller size.`,
    );
  }
  return {
    outcome: "processed",
    original,
    result: { width: target.width, height: target.height, sizeBytes: output.byteLength },
    content: output,
  };
}
