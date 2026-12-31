"use client";

import { Grid3x3, RotateCcw, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { loadModel } from "@/components/viewer/load-model";
import { createModelScene, disposeModel, type ModelScene } from "@/components/viewer/model-scene";
import { PreviewMessage } from "@/components/viewer/preview-message";
import { RequestError } from "@/components/viewer/request-status";
import { ToolButton, ViewerToolbar } from "@/components/viewer/viewer-toolbar";

const HINT_ID = "model-hint";
const ZOOM_FACTOR = 1.25;

interface ModelViewerProps {
  url: string;
  name: string;
  mimeType: string;
  onFailure: (error: unknown) => void;
}

export default function ModelViewer({ url, name, mimeType, onFailure }: ModelViewerProps) {
  const [status, setStatus] = useState<"loading" | "ready">("loading");
  const [isWireframe, setIsWireframe] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<ModelScene | null>(null);
  // Lets the effect report a failure without running again when the callback changes.
  const reportFailure = useEffectEvent(onFailure);

  useEffect(() => {
    const abort = new AbortController();

    async function load() {
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) throw new RequestError(response.status);
      const model = await loadModel(await response.arrayBuffer(), mimeType);
      if (abort.signal.aborted || !containerRef.current) return disposeModel(model);

      try {
        sceneRef.current = createModelScene(containerRef.current, model, {
          label: `3D model ${name}`,
          hintId: HINT_ID,
        });
      } catch (error) {
        disposeModel(model);
        throw error;
      }
      setStatus("ready");
    }

    load().catch((error: unknown) => {
      if (abort.signal.aborted) return;
      console.error("Model preview failed", error);
      reportFailure(error);
    });
    return () => {
      abort.abort();
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, [url, name, mimeType]);

  function toggleWireframe() {
    sceneRef.current?.setWireframe(!isWireframe);
    setIsWireframe(!isWireframe);
  }

  function reset() {
    sceneRef.current?.resetView();
    sceneRef.current?.setWireframe(false);
    setIsWireframe(false);
  }

  const isLoading = status === "loading";
  return (
    <div>
      <ViewerToolbar>
        <ToolButton
          icon={ZoomOut}
          label="Zoom out"
          disabled={isLoading}
          onClick={() => sceneRef.current?.scaleDistance(ZOOM_FACTOR)}
        />
        <ToolButton
          icon={ZoomIn}
          label="Zoom in"
          disabled={isLoading}
          onClick={() => sceneRef.current?.scaleDistance(1 / ZOOM_FACTOR)}
        />
        <ToolButton
          icon={Grid3x3}
          label="Wireframe"
          hasVisibleLabel
          isPressed={isWireframe}
          disabled={isLoading}
          onClick={toggleWireframe}
        />
        <ToolButton
          icon={RotateCcw}
          label="Reset"
          hasVisibleLabel
          disabled={isLoading}
          onClick={reset}
        />
      </ViewerToolbar>
      <div className="relative">
        <div
          ref={containerRef}
          className="h-[60vh] min-h-80 cursor-grab overflow-hidden active:cursor-grabbing"
        />
        {isLoading && (
          <div className="absolute inset-0">
            <PreviewMessage>Loading preview</PreviewMessage>
          </div>
        )}
      </div>
      <p id={HINT_ID} className="border-t border-border p-3 text-center text-[15px] text-muted">
        Drag to rotate, scroll or pinch to zoom, right-drag or use two fingers to move. On a
        keyboard, arrow keys move and Shift with arrow keys rotates.
      </p>
    </div>
  );
}
