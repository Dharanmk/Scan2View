"use client";

import type { ImageSettings } from "@/components/upload/image-settings";
import {
  type Dimensions,
  fitWithin,
  isSameSize,
  scaleToSide,
  SIZE_PRESETS,
} from "@/lib/processing/dimensions";
import { MAX_QUALITY } from "@/lib/processing/options";

interface OptionsPanelProps {
  settings: ImageSettings;
  /** Null until the browser has read the image, or if it cannot. */
  original: Dimensions | null;
  isPng: boolean;
  disabled: boolean;
  onChange: (settings: ImageSettings) => void;
}

const checkboxLabel = "flex min-h-10 cursor-pointer items-center gap-2 text-[15px]";

export function OptionsPanel({ settings, original, isPng, disabled, onChange }: OptionsPanelProps) {
  const update = (changes: Partial<ImageSettings>) => onChange({ ...settings, ...changes });

  function changeSide(side: keyof Dimensions, input: string) {
    if (!original) return;
    const digits = input.replace(/\D/g, "");
    if (digits === "") return update({ [side]: null });

    const length = Math.min(Math.max(1, Number(digits)), original[side]);
    update(settings.isAspectLocked ? scaleToSide(original, side, length) : { [side]: length });
  }

  function changeLock(isAspectLocked: boolean) {
    const width = settings.width ?? original?.width;
    const size = isAspectLocked && original && width ? scaleToSide(original, "width", width) : {};
    update({ isAspectLocked, ...size });
  }

  const presets = original
    ? [
        ...SIZE_PRESETS.map((box) => ({
          label: `${box.width} x ${box.height}`,
          size: fitWithin(original, box),
          isAvailable: !isSameSize(fitWithin(original, box), original),
        })),
        { label: "Original", size: original, isAvailable: true },
      ]
    : [];
  const isStretched =
    original !== null &&
    settings.width !== null &&
    settings.height !== null &&
    Math.abs(settings.width / settings.height / (original.width / original.height) - 1) > 0.01 &&
    !settings.isAspectLocked;

  return (
    <fieldset disabled={disabled} className="mt-6 rounded-card border border-border p-4">
      <legend className="px-1 font-medium">Image options</legend>

      <div className="flex items-baseline justify-between">
        <label htmlFor="image-quality" className="text-[15px]">
          Quality
        </label>
        <output htmlFor="image-quality" className="text-[15px] tabular-nums">
          {settings.quality}
        </output>
      </div>
      <input
        id="image-quality"
        type="range"
        min={1}
        max={MAX_QUALITY}
        value={settings.quality}
        onChange={(event) => update({ quality: event.target.valueAsNumber })}
        aria-describedby="image-quality-hint"
        className="mt-1 block h-8 w-full cursor-pointer accent-accent"
      />
      <p id="image-quality-hint" className="text-[15px] text-muted">
        {isPng
          ? "100 is lossless. Lower values limit the image to 256 colors, which makes smaller files but can cause visible banding."
          : "Lower values make smaller files with less detail."}
      </p>

      {original ? (
        <>
          <div className="mt-5 flex flex-wrap items-end gap-x-3 gap-y-2">
            {(["width", "height"] as const).map((side) => (
              <label key={side} className="text-[15px]">
                {side === "width" ? "Width" : "Height"} (px)
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="off"
                  value={settings[side] ?? ""}
                  onChange={(event) => changeSide(side, event.target.value)}
                  aria-invalid={settings[side] === null}
                  aria-describedby="image-size-hint"
                  className="mt-1 block h-10 w-28 rounded-card border border-muted bg-surface px-3 tabular-nums aria-invalid:border-error"
                />
              </label>
            ))}
            <label className={checkboxLabel}>
              <input
                type="checkbox"
                checked={settings.isAspectLocked}
                onChange={(event) => changeLock(event.target.checked)}
                className="size-4 accent-accent"
              />
              Keep proportions
            </label>
          </div>

          <div role="group" aria-label="Size presets" className="mt-3 flex flex-wrap gap-2">
            {presets.map(({ label, size, isAvailable }) => {
              const isSelected =
                isAvailable && settings.width === size.width && settings.height === size.height;
              return (
                <button
                  key={label}
                  type="button"
                  disabled={!isAvailable}
                  aria-pressed={isSelected}
                  onClick={() => update({ ...size, isAspectLocked: true })}
                  className="h-10 cursor-pointer rounded-button border border-border px-3 text-[15px] transition-colors enabled:hover:bg-background disabled:cursor-not-allowed disabled:opacity-50 aria-pressed:border-accent"
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p id="image-size-hint" className="mt-2 text-[15px] text-muted">
            {settings.width === null || settings.height === null
              ? "Enter both a width and a height."
              : isStretched
                ? "These proportions differ from the original, so the image will look stretched."
                : `The original is ${original.width} x ${original.height}. Images are never enlarged.`}
          </p>
        </>
      ) : (
        <p className="mt-5 text-[15px] text-muted">
          The size can be changed once your browser has read the image.
        </p>
      )}

      <label className={`${checkboxLabel} mt-4`}>
        <input
          type="checkbox"
          checked={settings.removeMetadata}
          onChange={(event) => update({ removeMetadata: event.target.checked })}
          aria-describedby="image-metadata-hint"
          className="size-4 accent-accent"
        />
        Remove metadata
      </label>
      <p id="image-metadata-hint" className="text-[15px] text-muted">
        Removes details such as location, date, and camera. When this is off, visitors can read them.
      </p>
    </fieldset>
  );
}
