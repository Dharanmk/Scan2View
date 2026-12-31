"use client";

import { useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { PREVIEW_FAILED, PreviewMessage } from "@/components/viewer/preview-message";
import { useElementWidth } from "@/components/viewer/use-element-width";
import { ViewerToolbar } from "@/components/viewer/viewer-toolbar";
import { fitWidthScale, keepCenter } from "@/components/viewer/zoom";
import { ZoomControls } from "@/components/viewer/zoom-controls";
import type { Dimensions } from "@/lib/processing/dimensions";

/** "whole" shows the entire image without enlarging it. */
type Zoom = "whole" | "width" | number;

/** Matches the max-h-[75vh] class below. */
const MAX_VIEWPORT_HEIGHT = 0.75;

interface ImageViewerProps {
  url: string;
  name: string;
  failureMessage?: string;
}

export function ImageViewer({ url, name, failureMessage = PREVIEW_FAILED }: ImageViewerProps) {
  const [hasFailed, setHasFailed] = useState(false);
  const [size, setSize] = useState<Dimensions | null>(null);
  const [zoom, setZoom] = useState<Zoom>("whole");
  const containerRef = useRef<HTMLDivElement>(null);
  const imageRef = useRef<HTMLImageElement>(null);
  const availableWidth = useElementWidth(containerRef);

  function readSize(image: HTMLImageElement) {
    // Images are not enlarged at first, except an SVG without its own size,
    // which fills the space. The size it is shown at then counts as 100%.
    setSize({
      width: Math.max(image.naturalWidth, image.clientWidth, 1),
      height: Math.max(image.naturalHeight, image.clientHeight, 1),
    });
  }

  useEffect(() => {
    // The image is in the server HTML, so it may finish before React listens.
    const image = imageRef.current;
    if (!image?.complete) return;
    if (image.naturalWidth > 0) readSize(image);
    // Loads it again, so that onLoad or onError reports the outcome.
    else image.src = url;
  }, [url]);

  if (hasFailed) return <PreviewMessage>{failureMessage}</PreviewMessage>;

  function currentScale(): number | null {
    if (!size || availableWidth === 0) return null;
    const fitWidth = fitWidthScale(size.width, availableWidth);
    if (zoom === "width") return fitWidth;
    if (zoom !== "whole") return zoom;
    return Math.min(1, fitWidth, (window.innerHeight * MAX_VIEWPORT_HEIGHT) / size.height);
  }

  function changeZoom(next: Zoom) {
    const container = containerRef.current;
    if (container) keepCenter(container, () => flushSync(() => setZoom(next)));
  }

  const scale = currentScale();
  const isWhole = zoom === "whole";
  return (
    <div>
      <ViewerToolbar>
        <ZoomControls
          scale={scale}
          isFitToWidth={zoom === "width"}
          onZoom={changeZoom}
          onFitWidth={() => changeZoom("width")}
          onReset={() => changeZoom("whole")}
        />
      </ViewerToolbar>
      <div
        ref={containerRef}
        role="region"
        aria-label="Image preview"
        tabIndex={0}
        className="max-h-[75vh] overflow-auto [scrollbar-gutter:stable] focus-visible:-outline-offset-2"
      >
        {/* Loading through <img> means scripts inside an SVG never run. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- private files must not go through the image cache */}
        <img
          ref={imageRef}
          src={url}
          alt={name}
          onLoad={(event) => readSize(event.currentTarget)}
          onError={() => setHasFailed(true)}
          className={`mx-auto block bg-white ${isWhole ? "max-h-[75vh] max-w-full" : "max-w-none"}`}
          // Must stay unset for the first render: the security policy blocks
          // style attributes in server HTML, but not changes made by scripts.
          style={isWhole || !size || !scale ? undefined : { width: size.width * scale }}
        />
      </div>
    </div>
  );
}
