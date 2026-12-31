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
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";

const INITIAL_DIRECTION = new Vector3(0.6, 0.5, 0.8).normalize();

export interface ModelScene {
  resetView: () => void;
  /** Values below 1 move closer to the model. */
  scaleDistance: (factor: number) => void;
  setWireframe: (isEnabled: boolean) => void;
  /** Releases everything the scene allocated, including the model. */
  dispose: () => void;
}

function forEachMaterial(model: Object3D, action: (material: Material) => void) {
  model.traverse((child) => {
    if (child instanceof Mesh) ([child.material].flat() as Material[]).forEach(action);
  });
}

export function disposeModel(model: Object3D) {
  forEachMaterial(model, (material) => {
    for (const value of Object.values(material)) {
      if (value instanceof Texture) value.dispose();
    }
    material.dispose();
  });
  model.traverse((child) => {
    if (child instanceof Mesh) child.geometry.dispose();
  });
}

/** Draws the model into the container. Frames are drawn only when something changes. */
export function createModelScene(
  container: HTMLElement,
  model: Object3D,
  { label, hintId }: { label: string; hintId: string },
): ModelScene {
  const bounds = new Box3().setFromObject(model).getBoundingSphere(new Sphere());
  if (!(bounds.radius > 0)) throw new Error("The model is empty");

  const renderer = new WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  // Tells screen readers to pass arrow keys on to the canvas.
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", label);
  canvas.setAttribute("aria-describedby", hintId);
  canvas.classList.add("focus-visible:-outline-offset-2");
  container.append(canvas);

  const camera = new PerspectiveCamera(45, 1, bounds.radius / 100, bounds.radius * 100);
  // The light travels with the camera, so the visible side is never dark.
  const keyLight = new DirectionalLight("#ffffff", 2.5);
  keyLight.position.set(1, 1, 1);
  camera.add(keyLight);
  const scene = new Scene();
  scene.add(new AmbientLight("#ffffff", 1.2), camera, model);

  const controls = new OrbitControls(camera, canvas);
  controls.minDistance = bounds.radius / 20;
  controls.maxDistance = bounds.radius * 30;
  // Arrow keys pan, and rotate together with Shift, while the canvas has focus.
  controls.listenToKeyEvents(canvas);
  controls.keyPanSpeed = 20;
  const render = () => renderer.render(scene, camera);
  controls.addEventListener("change", render);

  /** How much of the height the width covers, at most 1. Narrow views need more distance. */
  const measureNarrowness = () =>
    Math.min(1, Math.max(container.clientWidth, 1) / Math.max(container.clientHeight, 1));
  let narrowness = measureNarrowness();

  function resetView() {
    const distance = (bounds.radius * 2.8) / narrowness;
    camera.position.copy(INITIAL_DIRECTION).multiplyScalar(distance).add(bounds.center);
    controls.target.copy(bounds.center);
    controls.update();
  }

  function scaleDistance(factor: number) {
    // The controls enforce the minimum and maximum distance.
    camera.position.sub(controls.target).multiplyScalar(factor).add(controls.target);
    controls.update();
  }

  function setWireframe(isEnabled: boolean) {
    forEachMaterial(model, (material) => {
      if ("wireframe" in material) material.wireframe = isEnabled;
    });
    render();
  }

  const resizeObserver = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = container;
    if (width === 0 || height === 0) return;
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    // Keeps the model in view when a phone is rotated.
    const previous = narrowness;
    narrowness = measureNarrowness();
    scaleDistance(previous / narrowness);
    render();
  });
  resizeObserver.observe(container);
  resetView();

  return {
    resetView,
    scaleDistance,
    setWireframe,
    dispose() {
      resizeObserver.disconnect();
      controls.dispose();
      disposeModel(model);
      renderer.dispose();
      canvas.remove();
    },
  };
}
