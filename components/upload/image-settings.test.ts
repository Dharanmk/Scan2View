import { describe, expect, it } from "vitest";
import { defaultImageSettings, toImageOptions } from "@/components/upload/image-settings";

describe("image settings", () => {
  it.each([
    ["image/png", 100],
    ["image/jpeg", 90],
    ["image/webp", 90],
  ] as const)("start %s at quality %i with metadata removal on", (mimeType, quality) => {
    expect(defaultImageSettings(mimeType)).toMatchObject({ quality, removeMetadata: true });
  });

  it("request a resize only for a complete size that differs from the original", () => {
    const original = { width: 400, height: 300 };
    const settings = defaultImageSettings("image/png");
    expect(toImageOptions(settings, original)).toBeNull();
    expect(toImageOptions({ ...settings, ...original }, original)?.resize).toBeNull();
    const smaller = { width: 200, height: 150 };
    expect(toImageOptions({ ...settings, ...smaller }, original)?.resize).toEqual(smaller);
    expect(toImageOptions(settings, null)?.resize).toBeNull();
  });
});
