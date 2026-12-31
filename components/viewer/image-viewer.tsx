"use client";

import { useState } from "react";
import { PREVIEW_FAILED, PreviewMessage } from "@/components/viewer/preview-message";

export function ImageViewer({ url, name }: { url: string; name: string }) {
  const [hasFailed, setHasFailed] = useState(false);
  if (hasFailed) return <PreviewMessage>{PREVIEW_FAILED}</PreviewMessage>;

  return (
    // Loading through <img> means scripts inside an SVG never run.
    // eslint-disable-next-line @next/next/no-img-element -- private files must not go through the image cache
    <img
      src={url}
      alt={name}
      onError={() => setHasFailed(true)}
      className="mx-auto block max-h-[75vh] max-w-full bg-white"
    />
  );
}
