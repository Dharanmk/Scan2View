"use client";

import { useEffect, useState } from "react";

/**
 * Creates an object URL and passes it on. The returned function revokes it.
 * The type is set explicitly: browsers often report none, and show an SVG only
 * with the right one.
 */
export function provideObjectUrl(
  source: Blob,
  mimeType: string,
  onUrl: (url: string) => void,
): () => void {
  const url = URL.createObjectURL(new Blob([source], { type: mimeType }));
  onUrl(url);
  return () => URL.revokeObjectURL(url);
}

/** Null until the URL for this source exists. Revokes it on change and on unmount. */
export function useObjectUrl(source: Blob, mimeType: string): string | null {
  const [current, setCurrent] = useState<{ source: Blob; url: string } | null>(null);

  useEffect(
    () => provideObjectUrl(source, mimeType, (url) => setCurrent({ source, url })),
    [source, mimeType],
  );

  // Right after a change, the state still holds the URL of the previous source.
  return current?.source === source ? current.url : null;
}
