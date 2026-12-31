"use client";

import { useSyncExternalStore } from "react";

/** Matches Tailwind's lg breakpoint, where the home page has two columns. */
const WIDE = "(width >= 64rem)";

function subscribe(onChange: () => void): () => void {
  const query = window.matchMedia(WIDE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useIsWide(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(WIDE).matches,
    () => false,
  );
}
