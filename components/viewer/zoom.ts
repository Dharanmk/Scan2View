/** Scale factors, where 1 shows the content at its actual size. */
const ZOOM_STEPS = [0.1, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 4, 6, 8] as const;
export const MAX_ZOOM = 8;

/** Ignores rounding differences, so a step never repeats the current scale. */
const TOLERANCE = 0.005;

/** Returns null when there is no further step in that direction. */
export function nextZoom(scale: number, direction: "in" | "out"): number | null {
  const step =
    direction === "in"
      ? ZOOM_STEPS.find((candidate) => candidate > scale + TOLERANCE)
      : ZOOM_STEPS.findLast((candidate) => candidate < scale - TOLERANCE);
  return step ?? null;
}

export function fitWidthScale(contentWidth: number, availableWidth: number): number {
  return Math.min(MAX_ZOOM, availableWidth / contentWidth);
}

/** Phones refuse larger canvases, or run out of memory. */
const MAX_CANVAS_PIXELS = 16_000_000;
const MAX_CANVAS_SIDE = 8_192;

/** Pixels to draw per unit of content. Lower than ideal when the canvas would get too large. */
export function canvasScale(width: number, height: number, idealScale: number): number {
  return Math.min(
    idealScale,
    MAX_CANVAS_SIDE / Math.max(width, height),
    Math.sqrt(MAX_CANVAS_PIXELS / (width * height)),
  );
}

/** Runs an update that resizes the content, and keeps the same spot in the middle. */
export function keepCenter(container: HTMLElement, update: () => void): void {
  const { scrollLeft, scrollTop, clientWidth, clientHeight, scrollWidth, scrollHeight } = container;
  const x = (scrollLeft + clientWidth / 2) / scrollWidth;
  const y = (scrollTop + clientHeight / 2) / scrollHeight;
  update();
  container.scrollLeft = x * container.scrollWidth - container.clientWidth / 2;
  container.scrollTop = y * container.scrollHeight - container.clientHeight / 2;
}
