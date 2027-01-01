export interface AnimationConditions {
  prefersReducedMotion: boolean;
  /** A wide window with a mouse or touchpad. Phones and tablets save their battery. */
  isDesktop: boolean;
  savesData: boolean;
  /** Undefined in browsers that do not tell. */
  memoryGb: number | undefined;
  processors: number | undefined;
  /** Checked last, because it is the only condition that costs something. */
  hasFastWebgl: () => boolean;
}

/** Everything else gets the static background, without downloading three.js for it. */
export function shouldAnimate(conditions: AnimationConditions): boolean {
  const { prefersReducedMotion, isDesktop, savesData, memoryGb = 8, processors = 8 } = conditions;
  if (prefersReducedMotion || !isDesktop || savesData) return false;
  if (memoryGb <= 2 || processors <= 2) return false;
  return conditions.hasFastWebgl();
}

const MIN_FPS = 45;
const WINDOW_MS = 2_000;
/** One slow moment, such as opening a large file, is not enough. */
const SLOW_WINDOWS = 2;

/** Returns a function to call for every frame. It returns true when drawing stays too slow. */
export function createSlownessDetector(): (now: number) => boolean {
  let windowStart: number | null = null;
  let frames = 0;
  let slowWindows = 0;

  return (now) => {
    if (windowStart === null) {
      windowStart = now;
      return false;
    }
    frames += 1;
    const elapsed = now - windowStart;
    if (elapsed < WINDOW_MS) return false;

    slowWindows = (frames * 1000) / elapsed < MIN_FPS ? slowWindows + 1 : 0;
    windowStart = now;
    frames = 0;
    return slowWindows >= SLOW_WINDOWS;
  };
}

const FORM_COUNT = 3;
const FORM_SECONDS = 16;
/** The part of that time spent changing into the next form. */
const CHANGE_SHARE = 0.6;

/** How much each form contributes at a moment. The weights always add up to 1. */
export function formWeights(seconds: number): [number, number, number] {
  const position = (seconds / FORM_SECONDS) % FORM_COUNT;
  const current = Math.floor(position);
  const progress = Math.max(0, (position - current - (1 - CHANGE_SHARE)) / CHANGE_SHARE);
  const eased = progress * progress * (3 - 2 * progress);
  const weights: [number, number, number] = [0, 0, 0];
  weights[current] = 1 - eased;
  weights[(current + 1) % FORM_COUNT] = eased;
  return weights;
}
