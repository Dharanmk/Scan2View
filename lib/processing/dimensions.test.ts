import { describe, expect, it } from "vitest";
import { fitWithin, scaleToSide } from "@/lib/processing/dimensions";

const size = (width: number, height: number) => ({ width, height });
const FULL_HD = size(1920, 1080);

describe("fitWithin", () => {
  it.each([
    ["scales down", size(4000, 3000), size(1440, 1080)],
    ["fits wide images to the width", size(4000, 1000), size(1920, 480)],
    ["turns the box for portrait images", size(3000, 4000), size(1080, 1440)],
    ["never enlarges", size(800, 600), size(800, 600)],
    ["keeps an exact fit", FULL_HD, FULL_HD],
    ["keeps at least one pixel", size(10_000, 1), size(1920, 1)],
  ])("%s", (_label, original, expected) => {
    expect(fitWithin(original, FULL_HD)).toEqual(expected);
  });
});

describe("scaleToSide", () => {
  it.each([
    ["width", 1000, size(1000, 750)],
    ["height", 1500, size(2000, 1500)],
    ["width", 1001, size(1001, 751)],
    ["width", 9000, size(4000, 3000)],
    ["height", 1, size(1, 1)],
  ] as const)("sets the %s to %i", (side, length, expected) => {
    expect(scaleToSide(size(4000, 3000), side, length)).toEqual(expected);
  });
});
