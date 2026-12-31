import type { RateLimitStore, RateLimitWindow } from "@/lib/rate-limit/types";

const DEFAULT_MAX_KEYS = 10_000;

/** Counts in this process only: lost on restart and not shared between servers. */
export class MemoryRateLimitStore implements RateLimitStore {
  private readonly windows = new Map<string, RateLimitWindow>();

  constructor(private readonly maxKeys = DEFAULT_MAX_KEYS) {}

  async increment(key: string, windowMs: number): Promise<RateLimitWindow> {
    const now = Date.now();
    const current = this.windows.get(key);
    if (current && current.resetsAt > now) {
      current.count += 1;
      return { ...current };
    }

    this.windows.delete(key);
    if (this.windows.size >= this.maxKeys) this.makeRoom(now);
    const created = { count: 1, resetsAt: now + windowMs };
    this.windows.set(key, created);
    return { ...created };
  }

  async reset(key: string): Promise<void> {
    this.windows.delete(key);
  }

  /** Bounds memory when requests arrive from very many addresses. */
  private makeRoom(now: number) {
    for (const [key, window] of this.windows) {
      if (window.resetsAt <= now) this.windows.delete(key);
    }
    // Maps keep insertion order, so the first key is the oldest window.
    const [oldest] = this.windows.keys();
    if (this.windows.size >= this.maxKeys && oldest !== undefined) this.windows.delete(oldest);
  }
}
