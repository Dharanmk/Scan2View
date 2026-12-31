import { crc32 } from "node:zlib";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { IMAGE_LIMITS, processImage } from "@/lib/processing/image";

const DEFAULTS = { quality: 90, resize: null, removeMetadata: true };

const canvas = (width: number, height: number, alpha = 1) =>
  sharp({
    create: { width, height, channels: 4, background: { r: 200, g: 60, b: 40, alpha } },
  });

const noise = (width: number, height: number) =>
  sharp({
    create: {
      width,
      height,
      channels: 3,
      background: "#888",
      noise: { type: "gaussian", mean: 128, sigma: 40 },
    },
  });

/** 400 x 200 as stored, shown as 200 x 400, with a GPS position. */
const cameraPhoto = () =>
  canvas(400, 200)
    .withExif({
      IFD0: { Make: "Camera" },
      IFD3: { GPSLatitudeRef: "N", GPSLatitude: "51/1 30/1 0/1" },
    })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 100 })
    .toBuffer();

/** Inserts a chunk right after the PNG header. */
function withPngChunk(png: Buffer, type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const chunk = Buffer.alloc(4 + body.length + 4);
  chunk.writeUInt32BE(data.length, 0);
  body.copy(chunk, 4);
  chunk.writeUInt32BE(crc32(body), 4 + body.length);
  return Buffer.concat([png.subarray(0, 33), chunk, png.subarray(33)]);
}

async function processed(...args: Parameters<typeof processImage>) {
  const outcome = await processImage(...args);
  if (outcome.outcome !== "processed") throw new Error(`Unexpected outcome ${outcome.reason}`);
  return { ...outcome, metadata: await sharp(outcome.content).metadata() };
}

describe("metadata", () => {
  it("removes location and camera details but keeps the image upright", async () => {
    const source = await cameraPhoto();
    expect((await sharp(source).metadata()).exif).toBeDefined();

    const { metadata, original, result } = await processed(source, "image/jpeg", DEFAULTS);
    expect(metadata.exif).toBeUndefined();
    expect(metadata.orientation).toBeUndefined();
    expect(metadata).toMatchObject({ width: 200, height: 400, format: "jpeg" });
    expect(original).toMatchObject({ width: 200, height: 400, sizeBytes: source.length });
    expect(result).toMatchObject({ width: 200, height: 400 });
  });

  it("removes it even when the new file is larger", async () => {
    const source = await canvas(300, 300)
      .withExif({ IFD0: { Make: "Camera" } })
      .jpeg({ quality: 1 })
      .toBuffer();
    const options = { ...DEFAULTS, quality: 100 };
    const { metadata, result } = await processed(source, "image/jpeg", options);
    expect(result.sizeBytes).toBeGreaterThan(0);
    expect(metadata.exif).toBeUndefined();
  });

  it("keeps it on request, without rotating twice", async () => {
    const options = { quality: 20, resize: { width: 100, height: 200 }, removeMetadata: false };
    const { metadata } = await processed(await cameraPhoto(), "image/jpeg", options);
    expect(metadata.exif?.includes("Camera")).toBe(true);
    expect(metadata.autoOrient).toEqual({ width: 100, height: 200 });
  });
});

describe("size and quality", () => {
  it.each([
    ["image/jpeg", "jpeg"],
    ["image/png", "png"],
    ["image/webp", "webp"],
  ] as const)("resizes %s to the exact size and keeps the format", async (mimeType, format) => {
    const source = await noise(300, 200)[format]().toBuffer();
    const resize = { width: 150, height: 50 };
    const { metadata, result } = await processed(source, mimeType, { ...DEFAULTS, resize });
    expect(metadata).toMatchObject({ ...resize, format });
    expect(result.sizeBytes).toBeLessThan(source.length);
  });

  it.each([
    { width: 301, height: 200 },
    { width: 300, height: 201 },
  ])("refuses to enlarge to %j", async (resize) => {
    const source = await canvas(300, 200).png().toBuffer();
    await expect(processImage(source, "image/png", { ...DEFAULTS, resize })).rejects.toThrow(
      "cannot be larger",
    );
  });

  it("makes smaller files at lower quality", async () => {
    const source = await noise(300, 300).jpeg({ quality: 100 }).toBuffer();
    const high = await processed(source, "image/jpeg", DEFAULTS);
    const low = await processed(source, "image/jpeg", { ...DEFAULTS, quality: 10 });
    expect(low.result.sizeBytes).toBeLessThan(high.result.sizeBytes);
  });

  it("keeps PNG pixels exact at quality 100", async () => {
    const source = await noise(64, 64).png().toBuffer();
    const { content } = await processed(source, "image/png", { ...DEFAULTS, quality: 100 });
    const pixels = (data: Buffer) => sharp(data).raw().toBuffer();
    expect((await pixels(content)).equals(await pixels(source))).toBe(true);
  });

  it.each([90, 100])("keeps PNG transparency at quality %i", async (quality) => {
    const source = await canvas(50, 50, 0).png().toBuffer();
    const { content } = await processed(source, "image/png", { ...DEFAULTS, quality });
    const { channels } = await sharp(content).stats();
    expect(channels.at(-1)?.max).toBe(0);
  });

  it("keeps the original when only a smaller file was wanted and it is not smaller", async () => {
    const source = await noise(200, 200).jpeg({ quality: 5 }).toBuffer();
    const options = { quality: 100, resize: null, removeMetadata: false };
    expect(await processImage(source, "image/jpeg", options)).toMatchObject({
      outcome: "unchanged",
      reason: "not-smaller",
    });
  });
});

describe("animation", () => {
  it("leaves an animated WEBP unchanged", async () => {
    const frames = await Promise.all(
      [1, 0.5].map((alpha) => canvas(20, 20, alpha).png().toBuffer()),
    );
    const source = await sharp(frames, { join: { animated: true } }).webp().toBuffer();
    expect(await processImage(source, "image/webp", DEFAULTS)).toMatchObject({
      outcome: "unchanged",
      reason: "animated",
    });
  });

  it("leaves an animated PNG unchanged", async () => {
    const control = Buffer.alloc(8);
    control.writeUInt32BE(2, 0);
    const source = withPngChunk(await canvas(20, 20).png().toBuffer(), "acTL", control);
    expect(await processImage(source, "image/png", DEFAULTS)).toMatchObject({ reason: "animated" });
  });
});

describe("limits", () => {
  it.each([
    ["too many pixels", 30_000, 30_000],
    ["one side too long", 16_384, 1],
  ])("refuses a small file that declares %s", async (_label, width, height) => {
    const source = await canvas(10, 10).png().toBuffer();
    source.writeUInt32BE(width, 16);
    source.writeUInt32BE(height, 20);
    source.writeUInt32BE(crc32(source.subarray(12, 29)), 29);
    await expect(processImage(source, "image/png", DEFAULTS)).rejects.toThrow("too large");
  });

  it("limits PNG color reduction, but not lossless PNG", async () => {
    const source = await canvas(100, 100).png().toBuffer();
    const limits = { ...IMAGE_LIMITS, maxReducedPngPixels: 9_999 };
    await expect(processImage(source, "image/png", DEFAULTS, limits)).rejects.toThrow("PNG quality");
    const lossless = { ...DEFAULTS, quality: 100 };
    await expect(processImage(source, "image/png", lossless, limits)).resolves.toBeDefined();
  });

  it("explains a timeout", async () => {
    const source = await canvas(10, 10).jpeg().toBuffer();
    // The message sharp uses. Real timeouts depend on the speed of the machine.
    vi.spyOn(sharp.prototype, "toBuffer").mockRejectedValueOnce(new Error("timeout: 40% complete"));
    await expect(processImage(source, "image/jpeg", DEFAULTS)).rejects.toThrow("too long");
    vi.restoreAllMocks();
  });

  it.each(["truncated", "garbage"])("reports a %s image as damaged", async (kind) => {
    const source = await noise(200, 200).jpeg().toBuffer();
    const broken =
      kind === "truncated"
        ? source.subarray(0, source.length / 2)
        : Buffer.concat([source.subarray(0, 3), Buffer.alloc(500, 7)]);
    await expect(processImage(broken, "image/jpeg", DEFAULTS)).rejects.toThrow("damaged");
  });
});
