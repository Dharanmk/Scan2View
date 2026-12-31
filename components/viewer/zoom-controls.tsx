"use client";

import { MoveHorizontal, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { ToolButton } from "@/components/viewer/viewer-toolbar";
import { nextZoom } from "@/components/viewer/zoom";

interface ZoomControlsProps {
  /** The scale on screen, or null while the content is loading. */
  scale: number | null;
  isFitToWidth: boolean;
  onZoom: (scale: number) => void;
  onFitWidth: () => void;
  onReset: () => void;
}

export function ZoomControls({
  scale,
  isFitToWidth,
  onZoom,
  onFitWidth,
  onReset,
}: ZoomControlsProps) {
  const smaller = scale === null ? null : nextZoom(scale, "out");
  const larger = scale === null ? null : nextZoom(scale, "in");

  return (
    <>
      <ToolButton
        icon={ZoomOut}
        label="Zoom out"
        disabled={smaller === null}
        onClick={() => smaller !== null && onZoom(smaller)}
      />
      <p role="status" aria-label="Zoom" className="min-w-14 text-center text-[15px] tabular-nums">
        {scale === null ? "" : `${Math.round(scale * 100)}%`}
      </p>
      <ToolButton
        icon={ZoomIn}
        label="Zoom in"
        disabled={larger === null}
        onClick={() => larger !== null && onZoom(larger)}
      />
      <ToolButton
        icon={MoveHorizontal}
        label="Fit width"
        hasVisibleLabel
        isPressed={isFitToWidth}
        disabled={scale === null}
        onClick={onFitWidth}
      />
      <ToolButton
        icon={RotateCcw}
        label="Reset"
        hasVisibleLabel
        disabled={scale === null}
        onClick={onReset}
      />
    </>
  );
}
