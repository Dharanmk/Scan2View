"use client";

import { useEffect, useRef, useState } from "react";
import { shouldAnimate } from "@/components/background/animation-policy";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
/** The width matches Tailwind's lg breakpoint. Large tablets have a coarse pointer. */
const DESKTOP = "(width >= 64rem) and (hover: hover) and (pointer: fine)";

/** Not part of the standard types, because only some browsers have them. */
interface DeviceHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

function hasFastWebgl(): boolean {
  const context = document
    .createElement("canvas")
    .getContext("webgl2", { failIfMajorPerformanceCaveat: true });
  // Released at once, because browsers allow only a few.
  context?.getExtension("WEBGL_lose_context")?.loseContext();
  return context !== null;
}

function canAnimate(): boolean {
  const { deviceMemory, connection } = navigator as DeviceHints;
  return shouldAnimate({
    prefersReducedMotion: window.matchMedia(REDUCED_MOTION).matches,
    isDesktop: window.matchMedia(DESKTOP).matches,
    savesData: connection?.saveData ?? false,
    memoryGb: deviceMemory,
    processors: navigator.hardwareConcurrency,
    hasFastWebgl,
  });
}

/** Safari has no requestIdleCallback. */
function whenIdle(action: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(action, { timeout: 3_000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(action, 500);
  return () => window.clearTimeout(id);
}

/**
 * Decoration behind the home page. The static version is in the server HTML, and
 * the animation replaces it only on devices that suit it.
 */
export function SiteBackground() {
  const canvasHostRef = useRef<HTMLDivElement>(null);
  const [isAnimated, setIsAnimated] = useState(false);

  useEffect(() => {
    let stop: (() => void) | null = null;

    function start(): () => void {
      let isCurrent = true;
      let disposeScene: (() => void) | null = null;

      function end() {
        isCurrent = false;
        cancelIdle();
        disposeScene?.();
        disposeScene = null;
        setIsAnimated(false);
      }

      const cancelIdle = whenIdle(() => {
        if (!canAnimate()) return;
        import("@/components/background/particle-scene")
          .then(({ createParticleScene }) => {
            if (!isCurrent || !canvasHostRef.current) return;
            disposeScene = createParticleScene(canvasHostRef.current, end);
            setIsAnimated(true);
          })
          // The static version is still there, so nothing is missing for the visitor.
          .catch((error: unknown) => console.warn("The background stays static", error));
      });
      return end;
    }

    function restart() {
      stop?.();
      stop = start();
    }

    restart();
    const queries = [REDUCED_MOTION, DESKTOP].map((query) => window.matchMedia(query));
    queries.forEach((query) => query.addEventListener("change", restart));
    return () => {
      queries.forEach((query) => query.removeEventListener("change", restart));
      stop?.();
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="scene-glow pointer-events-none fixed inset-0 -z-10 overflow-hidden forced-colors:hidden print:hidden"
    >
      <div
        className={`scene-cloud absolute inset-0 transition-opacity duration-1000 ${isAnimated ? "opacity-0" : ""}`}
      />
      <div
        ref={canvasHostRef}
        className={`absolute inset-0 transition-opacity duration-1000 ${isAnimated ? "" : "opacity-0"}`}
      />
    </div>
  );
}
