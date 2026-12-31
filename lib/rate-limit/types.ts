export interface RateLimitWindow {
  /** Attempts in the current window, including this one. */
  count: number;
  /** When the window ends, in milliseconds since the epoch. */
  resetsAt: number;
}

/** Implement this with Redis or similar to share limits between servers. */
export interface RateLimitStore {
  /** Counts one attempt, starting a new window when there is none. Must be atomic. */
  increment(key: string, windowMs: number): Promise<RateLimitWindow>;
  /** Forgets all attempts for a key. */
  reset(key: string): Promise<void>;
}
