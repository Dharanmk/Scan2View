"use client";

import { useEffect, useRef, useState } from "react";
import {
  AmbientLight,
  Box3,
  DirectionalLight,
  Material,
  Mesh,
  type Object3D,
  PerspectiveCamera,
  Scene,
  Sphere,
  Texture,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { loadModel } from "@/components/viewer/load-model";
import { PREVIEW_FAILED, PreviewMessage } from "@/components/viewer/preview-message";

function disposeModel(model: Object3D) {
  model.traverse((child) => {
    if (!(child instanceof Mesh)) return;
    child.geometry.dispose();
    for (const material of [child.material].flat() as Material[]) {
      for (const value of Object.values(material)) {
        if (value instanceof Texture) value.dispose();
      }
      material.dispose();
    }
  });
}

/** Draws the model and returns a function that releases everything it allocated. */
function showModel(container: HTMLElement, model: Object3D): () => void {
  const bounds = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  if (!(bounds.radius > 0)) throw new Error("The model is empty");

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  container.append(renderer.domElement);

  const camera = new PerspectiveCamera(45, 1, bounds.radius / 100, bounds.radius * 100);
  // The light travels with the camera, so the visible side is never dark.
  const keyLight = new DirectionalLight("#ffffff", 2.5);
  keyLight.position.set(1, 1, 1);
  camera.add(keyLight);
  const scene = new Scene();
  scene.add(new AmbientLight("#ffffff", 1.2), camera, model);

  const controls = new OrbitControls(camera, renderer.domElement);
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  const resizeObserver = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    render();
  });
  resizeObserver.observe(container);

  // Far enough to fit the bounding sphere on narrow screens too.
  const aspect = container.clientWidth / Math.max(container.clientHeight, 1);
  const distance = (bounds.radius * 2.8) / Math.min(1, aspect);
  camera.position.set(0.6, 0.5, 0.8).setLength(distance).add(bounds.center);
  controls.target.copy(bounds.center);
  controls.update();

  return () => {
    resizeObserver.disconnect();
    controls.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

interface ModelViewerProps {
  url: string;
  name: string;
  mimeType: string;
}

export default function ModelViewer({ url, name, mimeType }: ModelViewerProps) {
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const abort = new AbortController();
    let cleanUp = () => {};

    async function load() {
      const response = await fetch(url, { signal: abort.signal });
      if (!response.ok) throw new Error(`Unexpected status ${response.status}`);
      const model = await loadModel(await response.arrayBuffer(), mimeType);
      if (abort.signal.aborted || !containerRef.current) return disposeModel(model);

      cleanUp = () => disposeModel(model);
      const removeView = showModel(containerRef.current, model);
      cleanUp = () => {
        removeView();
        disposeModel(model);
      };
      setStatus("ready");
    }

    load().catch((error: unknown) => {
      if (abort.signal.aborted) return;
      console.error("Model preview failed", error);
      setStatus("failed");
    });
    return () => {
      abort.abort();
      cleanUp();
    };
  }, [url, mimeType]);

  if (status === "failed") return <PreviewMessage>{PREVIEW_FAILED}</PreviewMessage>;

  return (
    <div className="relative">
      <div
        ref={containerRef}
        role="img"
        aria-label={`3D model ${name}`}
        className="h-[60vh] min-h-80 cursor-grab overflow-hidden active:cursor-grabbing"
      />
      {status === "loading" && (
        <div className="absolute inset-0">
          <PreviewMessage>Loading preview</PreviewMessage>
        </div>
      )}
      <p className="border-t border-border p-3 text-center text-[15px] text-muted">
        Drag to rotate, scroll or pinch to zoom, right-drag or use two fingers to move.
      </p>
    </div>
  );
}
