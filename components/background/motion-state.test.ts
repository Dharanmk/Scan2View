import { beforeEach, describe, expect, it, vi } from "vitest";

/** Loads the module as a new page would, with the cookies the browser has. */
async function openPage(cookie = "", protocol = "https:") {
  vi.resetModules();
  const page = { cookie };
  vi.stubGlobal("document", page);
  vi.stubGlobal("window", { location: { protocol } });
  return { page, motion: await import("@/components/background/motion-state") };
}

beforeEach(() => {
  return () => vi.unstubAllGlobals();
});

describe("the motion state", () => {
  it("has nothing to pause until the animation runs, and again after it ends", async () => {
    const { motion } = await openPage();
    expect(motion.getMotionState()).toBe("unavailable");
    motion.setMotionAvailable(true);
    expect(motion.getMotionState()).toBe("running");
    motion.setMotionAvailable(false);
    expect(motion.getMotionState()).toBe("unavailable");
  });

  it("remembers a pause for a year, and removes the cookie on resume", async () => {
    const { page, motion } = await openPage();
    motion.setMotionAvailable(true);

    motion.toggleMotion();
    expect(motion.getMotionState()).toBe("paused");
    expect(page.cookie).toBe(
      "background=paused; Path=/; Max-Age=31536000; SameSite=Lax; Secure",
    );

    motion.toggleMotion();
    expect(motion.getMotionState()).toBe("running");
    expect(page.cookie).toContain("Max-Age=0;");
  });

  it("starts paused on the next visit", async () => {
    const { motion } = await openPage("theme=dark; background=paused");
    motion.setMotionAvailable(true);
    expect(motion.getMotionState()).toBe("paused");
  });

  it("keeps the choice within the page when cookies are blocked", async () => {
    const { page, motion } = await openPage();
    motion.setMotionAvailable(true);
    motion.toggleMotion();
    page.cookie = "";
    motion.setMotionAvailable(false);
    motion.setMotionAvailable(true);
    expect(motion.getMotionState()).toBe("paused");
  });

  it("omits Secure on plain HTTP, where browsers would refuse the cookie", async () => {
    const { page, motion } = await openPage("", "http:");
    motion.toggleMotion();
    expect(page.cookie).not.toContain("Secure");
  });

  it("tells subscribers about changes until they unsubscribe", async () => {
    const { motion } = await openPage();
    const listener = vi.fn();
    const unsubscribe = motion.subscribeToMotion(listener);
    motion.setMotionAvailable(true);
    motion.toggleMotion();
    expect(listener).toHaveBeenCalledTimes(2);
    unsubscribe();
    motion.toggleMotion();
    expect(listener).toHaveBeenCalledTimes(2);
  });
});

it.each([
  ["", false],
  ["background=paused", true],
  ["background=running", false],
  ["other-background=paused", false],
  ["background=paused2", false],
])("reads the cookies %j as paused: %s", async (cookies, expected) => {
  const { motion } = await openPage();
  expect(motion.isPausedInCookies(cookies)).toBe(expected);
});
