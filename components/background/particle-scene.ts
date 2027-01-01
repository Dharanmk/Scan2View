import {
  BufferAttribute,
  BufferGeometry,
  Color,
  LinearSRGBColorSpace,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from "three";
import { createSlownessDetector, formWeights } from "@/components/background/animation-policy";
import {
  FRAGMENT_SHADER,
  MAX_TEXT_AREAS,
  VERTEX_SHADER,
} from "@/components/background/particle-shaders";

/** Dense at laptop size, and still one draw call with under 300 KB of data. */
const POINT_COUNT = 12_000;
const MAX_PIXEL_RATIO = 1.5;
const POINT_SIZE = 2.4;
const CAMERA_DISTANCE = 6;
const FIELD_OF_VIEW = 40;
/** Where the cloud sits in the window: mainly below and beside the preview card. */
const CENTER = { x: 0.37, y: 0.66 };
const FEATHER = 48;
const MAX_TILT = 0.12;
const TEXT_SELECTOR = "[data-over-background], footer";

/** Spreads places evenly, so the cloud has no clumps or visible rows. */
function createGeometry(): BufferGeometry {
  const places = new Float32Array(POINT_COUNT * 3);
  const scatter = new Float32Array(POINT_COUNT * 3);
  for (let index = 0; index < POINT_COUNT; index += 1) {
    places[index * 3] = (index * 0.754877666) % 1;
    places[index * 3 + 1] = (index * 0.569840291) % 1;
    places[index * 3 + 2] = Math.random();
    for (let axis = 0; axis < 3; axis += 1) {
      // Mostly close to the surface, with a few stray points.
      scatter[index * 3 + axis] = (Math.random() * 2 - 1) ** 3 * 4;
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(places, 3));
  geometry.setAttribute("scatter", new BufferAttribute(scatter, 3));
  return geometry;
}

export interface ParticleScene {
  setPaused: (next: boolean) => void;
  /** Releases everything. */
  dispose: () => void;
}

/**
 * Draws the animated cloud into the container. Calls onUnavailable when drawing
 * is too slow or the graphics context is lost.
 */
export function createParticleScene(
  container: HTMLElement,
  onUnavailable: () => void,
): ParticleScene {
  const renderer = new WebGLRenderer({
    alpha: true,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  const canvas = renderer.domElement;
  const geometry = createGeometry();
  const textAreas = Array.from({ length: MAX_TEXT_AREAS }, () => new Vector4());
  const uniforms = {
    uTime: { value: 0 },
    uForms: { value: new Vector3() },
    uPointSize: { value: 1 },
    uPointColor: { value: new Color() },
    uLimitColor: { value: new Color() },
    uTextAreas: { value: textAreas },
    uFeather: { value: FEATHER },
  };
  const material = new ShaderMaterial({
    uniforms,
    vertexShader: VERTEX_SHADER,
    fragmentShader: FRAGMENT_SHADER,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const points = new Points(geometry, material);
  // The shader moves the points, so three.js cannot know where they are.
  points.frustumCulled = false;
  const scene = new Scene();
  scene.add(points);
  const camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 50);
  camera.position.z = CAMERA_DISTANCE;

  const pointer = { x: 0, y: 0 };
  let seconds = 0;
  let frame = 0;
  let previous: number | null = null;
  let isSlow = createSlownessDetector();
  let isReduced = false;
  let isPaused = false;

  function readColors() {
    const styles = getComputedStyle(document.documentElement);
    const read = (name: string, target: Color) =>
      // Colors are written to the screen as they are, so they must not be converted.
      target.setStyle(styles.getPropertyValue(name).trim(), LinearSRGBColorSpace);
    read("--scene-point", uniforms.uPointColor.value);
    read("--scene-limit", uniforms.uLimitColor.value);
  }

  function updateColors() {
    readColors();
    redrawPaused();
  }

  function resize() {
    const { clientWidth: width, clientHeight: height } = container;
    if (width === 0 || height === 0) return;
    const ratio = Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO);
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();

    const visibleHeight = 2 * CAMERA_DISTANCE * Math.tan((FIELD_OF_VIEW * Math.PI) / 360);
    const visibleWidth = visibleHeight * camera.aspect;
    points.position.set((CENTER.x - 0.5) * visibleWidth, (0.5 - CENTER.y) * visibleHeight, 0);
    points.scale.setScalar(visibleWidth * 0.2);
    uniforms.uPointSize.value = POINT_SIZE * ratio;
    uniforms.uFeather.value = FEATHER * ratio;
  }

  /** Read for every frame, because scrolling and the upload steps move the text. */
  function locateText() {
    const ratio = renderer.getPixelRatio();
    const elements = document.querySelectorAll(TEXT_SELECTOR);
    textAreas.forEach((area, index) => {
      const box = elements[index]?.getBoundingClientRect();
      // Without text, the area lies far outside the picture.
      if (!box) return area.setScalar(-1e5);
      const bottom = window.innerHeight - box.bottom;
      const top = window.innerHeight - box.top;
      area.set(box.left, bottom, box.right, top).multiplyScalar(ratio);
    });
  }

  function draw(elapsed: number) {
    seconds += elapsed;
    uniforms.uTime.value = seconds;
    uniforms.uForms.value.fromArray(formWeights(seconds));
    locateText();
    // Follows the pointer slowly, and independently of the frame rate.
    const follow = 1 - Math.exp(-elapsed * 2);
    const turn = Math.sin(seconds * 0.08) * 0.35;
    points.rotation.y += (turn + pointer.x * MAX_TILT - points.rotation.y) * follow;
    points.rotation.x += (0.3 + pointer.y * MAX_TILT - points.rotation.x) * follow;
    renderer.render(scene, camera);
  }

  function animate(now: number) {
    frame = requestAnimationFrame(animate);
    draw(previous === null ? 0 : Math.min((now - previous) / 1000, 0.1));
    previous = now;
    if (!isSlow(now)) return;
    if (isReduced) return onUnavailable();
    isReduced = true;
    geometry.setDrawRange(0, POINT_COUNT / 2);
    isSlow = createSlownessDetector();
  }

  function updateRunning() {
    cancelAnimationFrame(frame);
    previous = null;
    // Time without frames must not count as slow.
    isSlow = createSlownessDetector();
    if (document.hidden) return;
    frame = requestAnimationFrame(isPaused ? () => draw(0) : animate);
  }

  /** Text and colors can change while paused, and the same frame must follow them. */
  function redrawPaused() {
    if (isPaused) updateRunning();
  }

  function followPointer(event: PointerEvent) {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1;
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1;
  }

  const listeners = new AbortController();
  const { signal } = listeners;
  document.addEventListener("visibilitychange", updateRunning, { signal });
  window.addEventListener("pointermove", followPointer, { signal, passive: true });
  window.addEventListener("scroll", redrawPaused, { signal, passive: true });
  canvas.addEventListener("webglcontextlost", onUnavailable, { signal });
  window
    .matchMedia("(prefers-color-scheme: dark)")
    .addEventListener("change", updateColors, { signal });
  const themeObserver = new MutationObserver(updateColors);
  themeObserver.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  const resizeObserver = new ResizeObserver((entries) => {
    // Resizing clears the picture, so it is done only when the window changed.
    if (entries.some((entry) => entry.target === container)) resize();
    redrawPaused();
  });
  resizeObserver.observe(container);
  // The footer moves when the upload steps change the height of the page.
  resizeObserver.observe(document.body);

  points.rotation.x = 0.3;
  readColors();
  resize();
  container.append(canvas);
  updateRunning();

  return {
    setPaused(next) {
      if (next === isPaused) return;
      isPaused = next;
      updateRunning();
    },
    dispose() {
      cancelAnimationFrame(frame);
      listeners.abort();
      themeObserver.disconnect();
      resizeObserver.disconnect();
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      // Browsers allow only a few contexts, and the 3D viewer needs one.
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
