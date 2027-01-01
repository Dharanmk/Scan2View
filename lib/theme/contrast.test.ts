import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

type Palette = Record<string, string>;

const css = readFileSync("app/globals.css", "utf8");

/** Reads the color variables that directly follow a selector. */
function paletteAfter(selector: string): Palette {
  const start = css.indexOf(selector);
  if (start === -1) throw new Error(`${selector} is missing in globals.css`);
  const block = css.slice(start + selector.length).split(/[{}]/)[0] ?? "";
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+): (#[0-9a-f]{6});/g)].map(([, name = "", value = ""]) => [name, value]),
  );
}

const light = paletteAfter(":root {");
const dark = paletteAfter('&[data-theme="dark"] {');
const systemDark = paletteAfter('&:not([data-theme="light"]) {');

/** Relative luminance as defined by WCAG. */
function luminance(hex: string): number {
  const [red = 0, green = 0, blue = 0] = [1, 3, 5]
    .map((index) => Number.parseInt(hex.slice(index, index + 2), 16) / 255)
    .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(palette: Palette, first: string, second: string): number {
  const [a, b] = [first, second].map((name) => {
    const color = palette[name];
    if (!color) throw new Error(`The color ${name} is missing`);
    return luminance(color);
  }) as [number, number];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const AREAS = ["background", "surface", "raised"];
const pairs = (colors: string[]) => colors.flatMap((color) => AREAS.map((area) => [color, area] as const));

const TEXT_PAIRS = [
  ...pairs(["foreground", "muted", "accent", "success", "warning", "error"]),
  ["on-accent", "accent"],
  ["on-accent", "accent-hover"],
  // The label of the danger button.
  ["surface", "error"],
  // The heading, intro, and footer of the home page, on its background.
  ["foreground", "scene-limit"],
  ["muted", "scene-limit"],
  ["foreground", "scene-glow"],
  ["muted", "scene-glow"],
] as const;
// Focus rings and active outlines use the accent color.
const CONTROL_PAIRS = pairs(["accent", "control"]);

describe.each([
  ["light", light],
  ["dark", dark],
])("the %s theme", (_name, palette) => {
  it.each(TEXT_PAIRS)("has readable %s text on %s", (color, area) => {
    expect(contrast(palette, color, area)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(CONTROL_PAIRS)("has visible %s outlines on %s", (color, area) => {
    expect(contrast(palette, color, area)).toBeGreaterThanOrEqual(3);
  });
});

it("measures contrast as WCAG does", () => {
  const sample = { black: "#000000", white: "#ffffff", gray: "#767676" };
  expect(contrast(sample, "black", "white")).toBeCloseTo(21, 5);
  expect(contrast(sample, "gray", "white")).toBeCloseTo(4.54, 2);
});

it("defines the same colors in both themes, and the same dark theme twice", () => {
  expect(Object.keys(light)).toHaveLength(16);
  expect(Object.keys(dark)).toEqual(Object.keys(light));
  expect(systemDark).toEqual(dark);
});

it("uses the page background for the browser bar", () => {
  const layout = readFileSync("app/layout.tsx", "utf8");
  const colors = [...layout.matchAll(/color: "(#[0-9a-f]{6})"/g)].map(([, color]) => color);
  expect(colors).toEqual([light.background, dark.background]);
});
