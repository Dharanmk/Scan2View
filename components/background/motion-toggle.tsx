"use client";

import { Pause } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  getMotionState,
  subscribeToMotion,
  toggleMotion,
} from "@/components/background/motion-state";

/**
 * Shown only while there is an animation to pause. The name never changes:
 * aria-pressed tells the state, and changing both would contradict each other.
 */
export function MotionToggle() {
  const state = useSyncExternalStore(subscribeToMotion, getMotionState, () => "unavailable");
  if (state === "unavailable") return null;

  const isPaused = state === "paused";
  return (
    <button
      type="button"
      onClick={toggleMotion}
      aria-label="Pause background animation"
      aria-pressed={isPaused}
      title="Pause background animation"
      className={`inline-flex size-10 cursor-pointer items-center justify-center rounded-button border bg-surface transition-colors ${
        isPaused ? "border-accent text-accent" : "border-border text-muted hover:text-foreground"
      }`}
    >
      <Pause aria-hidden="true" className="size-[18px]" />
    </button>
  );
}
