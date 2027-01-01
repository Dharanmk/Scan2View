/** Exists only while the visitor wants the background paused. */
const PAUSE_COOKIE = "background";
const PAUSED = "paused";
const ONE_YEAR_SECONDS = 60 * 60 * 24 * 365;

/** "unavailable" means that the background is static, so there is nothing to pause. */
export type MotionState = "unavailable" | "running" | "paused";

// Shared by the background and the button in the header, which are far apart in the page.
const listeners = new Set<() => void>();
let isAvailable = false;
let isPaused: boolean | null = null;

export function isPausedInCookies(cookies: string): boolean {
  return cookies.split("; ").includes(`${PAUSE_COOKIE}=${PAUSED}`);
}

/** Reads the cookie only once, so the choice also holds where cookies are blocked. */
function readPaused(): boolean {
  isPaused ??= isPausedInCookies(document.cookie);
  return isPaused;
}

function notify() {
  listeners.forEach((listener) => listener());
}

export function getMotionState(): MotionState {
  if (!isAvailable) return "unavailable";
  return readPaused() ? "paused" : "running";
}

export function subscribeToMotion(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setMotionAvailable(next: boolean) {
  isAvailable = next;
  notify();
}

export function toggleMotion() {
  isPaused = !readPaused();
  const secure = window.location.protocol === "https:" ? "; Secure" : "";
  const maxAge = isPaused ? ONE_YEAR_SECONDS : 0;
  document.cookie = `${PAUSE_COOKIE}=${PAUSED}; Path=/; Max-Age=${maxAge}; SameSite=Lax${secure}`;
  notify();
}
