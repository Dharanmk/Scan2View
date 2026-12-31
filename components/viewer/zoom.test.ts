import { describe, expect, it } from "vitest";
import { canvasScale, fitWidthScale, keepCenter, nextZoom } from "@/components/viewer/zoom";

describe("nextZoom", () => {
  it.each([
    [1, "in", 1.25],
    [1, "out", 0.75],
    [0.62, "in", 0.75],
    [0.62, "out", 0.5],
    [0.7499, "in", 1],
    [8, "in", null],
    [0.1, "out", null],
    [0.04, "in", 0.1],
    [0.04, "out", null],
  ] as const)("goes from %d %s to %s", (scale, direction, expected) => {
    expect(nextZoom(scale, direction)).toBe(expected);
  });
});

it("fits the width, without enlarging tiny content endlessly", () => {
  expect(fitWidthScale(2000, 1000)).toBe(0.5);
  expect(fitWidthScale(500, 1000)).toBe(2);
  expect(fitWidthScale(1, 1000)).toBe(8);
});

describe("canvasScale", () => {
  it("keeps the ideal scale for normal pages", () => {
    expect(canvasScale(600, 800, 2)).toBe(2);
  });

  it.each([
    [600, 800],
    [100, 14_000],
    [14_400, 14_400],
  ])("limits the canvas of a %i x %i page", (width, height) => {
    const scale = canvasScale(width, height, 16);
    expect(width * scale * height * scale).toBeLessThanOrEqual(16_000_001);
    expect(Math.max(width, height) * scale).toBeLessThanOrEqual(8_193);
  });
});

it("keeps the middle of the view in place", () => {
  const container = {
    clientWidth: 100,
    clientHeight: 100,
    scrollWidth: 200,
    scrollHeight: 400,
    scrollLeft: 50,
    scrollTop: 0,
  } as HTMLElement;
  keepCenter(container, () => Object.assign(container, { scrollWidth: 400, scrollHeight: 800 }));
  expect(container).toMatchObject({ scrollLeft: 150, scrollTop: 50 });
});
