import { describe, expect, it, vi } from "vitest";
import {
  type AnimationConditions,
  createSlownessDetector,
  formWeights,
  shouldAnimate,
} from "@/components/background/animation-policy";

const laptop: AnimationConditions = {
  prefersReducedMotion: false,
  isDesktop: true,
  savesData: false,
  memoryGb: 8,
  processors: 8,
  hasFastWebgl: () => true,
};

describe("shouldAnimate", () => {
  it("animates on a laptop, also when the browser reveals no hardware details", () => {
    expect(shouldAnimate(laptop)).toBe(true);
    expect(shouldAnimate({ ...laptop, memoryGb: undefined, processors: undefined })).toBe(true);
  });

  it.each<[string, Partial<AnimationConditions>]>([
    ["reduced motion", { prefersReducedMotion: true }],
    ["phones and tablets", { isDesktop: false }],
    ["data saver", { savesData: true }],
    ["little memory", { memoryGb: 2 }],
    ["a weak processor", { processors: 2 }],
  ])("stays static for %s, without trying WebGL", (_reason, change) => {
    const hasFastWebgl = vi.fn(() => true);
    expect(shouldAnimate({ ...laptop, ...change, hasFastWebgl })).toBe(false);
    expect(hasFastWebgl).not.toHaveBeenCalled();
  });

  it("stays static without fast WebGL", () => {
    expect(shouldAnimate({ ...laptop, hasFastWebgl: () => false })).toBe(false);
  });
});

describe("createSlownessDetector", () => {
  /** Returns the second in which drawing was found too slow, or null. */
  function run(fpsPerSecond: number[]): number | null {
    const isSlow = createSlownessDetector();
    let now = 0;
    for (const [second, fps] of fpsPerSecond.entries()) {
      for (let frame = 0; frame < fps; frame += 1) {
        now += 1000 / fps;
        if (isSlow(now)) return second;
      }
    }
    return null;
  }

  it("accepts 60 and 50 frames per second", () => {
    expect(run(Array(20).fill(60))).toBeNull();
    expect(run(Array(20).fill(50))).toBeNull();
  });

  it("reports lasting slowness, but not a short one", () => {
    expect(run(Array(10).fill(30))).toBeLessThanOrEqual(5);
    expect(run([60, 60, 20, 60, 60, 60, 60, 60, 60, 60])).toBeNull();
  });
});

describe("formWeights", () => {
  it("always adds up to one and never jumps", () => {
    let previous = formWeights(0);
    for (let seconds = 0; seconds < 100; seconds += 0.1) {
      const weights = formWeights(seconds);
      expect(weights[0] + weights[1] + weights[2]).toBeCloseTo(1, 10);
      weights.forEach((weight, index) => {
        expect(Math.abs(weight - (previous[index] ?? 0))).toBeLessThan(0.03);
      });
      previous = weights;
    }
  });
});
