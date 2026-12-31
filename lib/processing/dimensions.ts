export interface Dimensions {
  width: number;
  height: number;
}

export const SIZE_PRESETS: readonly Dimensions[] = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
];

/**
 * Largest size with the same proportions that fits the box, never larger than
 * the original. The box is turned to match portrait images.
 */
export function fitWithin(original: Dimensions, box: Dimensions): Dimensions {
  const isPortrait = original.height > original.width;
  const long = Math.max(box.width, box.height);
  const short = Math.min(box.width, box.height);
  const [maxWidth, maxHeight] = isPortrait ? [short, long] : [long, short];
  const scale = Math.min(1, maxWidth / original.width, maxHeight / original.height);
  return {
    width: Math.max(1, Math.round(original.width * scale)),
    height: Math.max(1, Math.round(original.height * scale)),
  };
}

/** Applies a new length to one side and keeps the proportions, without enlarging. */
export function scaleToSide(
  original: Dimensions,
  side: keyof Dimensions,
  length: number,
): Dimensions {
  const scale = Math.min(1, length / original[side]);
  const scaled = {
    width: Math.max(1, Math.round(original.width * scale)),
    height: Math.max(1, Math.round(original.height * scale)),
  };
  return { ...scaled, [side]: Math.min(length, original[side]) };
}

export function isSameSize(a: Dimensions, b: Dimensions): boolean {
  return a.width === b.width && a.height === b.height;
}
