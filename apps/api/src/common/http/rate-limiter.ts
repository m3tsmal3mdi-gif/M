/** How many attempts one key may make within a sliding window. */
export interface RateLimitPolicy {
  readonly limit: number;
  readonly windowMs: number;
}

/** Outcome of one attempt. `retryAfterMs` is set only when the attempt was refused. */
export type RateLimitDecision =
  { readonly allowed: true } | { readonly allowed: false; readonly retryAfterMs: number };

/** Keys remembered at most, so memory stays bounded even under many distinct addresses. */
const DEFAULT_MAX_KEYS = 10_000;

/**
 * In-memory sliding-window limiter: at most `limit` attempts per key in any `windowMs`. A refused
 * attempt is not counted, so waiting for the window always lets the key in again.
 *
 * State lives in this process only. That is enough while the server runs as a single instance
 * (the preview on Render); several instances would each apply the limit separately.
 */
export class SlidingWindowRateLimiter {
  private readonly attempts = new Map<string, number[]>();

  constructor(
    private readonly policy: RateLimitPolicy,
    private readonly maxKeys = DEFAULT_MAX_KEYS,
  ) {}

  /** Records an attempt for `key` at `now` (milliseconds), unless the key is over its limit. */
  attempt(key: string, now = Date.now()): RateLimitDecision {
    const windowStart = now - this.policy.windowMs;
    const recent = (this.attempts.get(key) ?? []).filter((time) => time > windowStart);

    if (recent.length >= this.policy.limit) {
      this.attempts.set(key, recent);
      // The oldest attempt in the window is the first to leave it.
      const oldest = recent[0] ?? now;
      return { allowed: false, retryAfterMs: Math.max(oldest - windowStart, 1) };
    }

    recent.push(now);
    // Re-inserting moves the key to the end, so the map stays ordered by last activity.
    this.attempts.delete(key);
    this.makeRoom(windowStart);
    this.attempts.set(key, recent);
    return { allowed: true };
  }

  /** Number of keys currently remembered. */
  get size(): number {
    return this.attempts.size;
  }

  private makeRoom(windowStart: number): void {
    if (this.attempts.size < this.maxKeys) {
      return;
    }
    for (const [key, times] of this.attempts) {
      if ((times.at(-1) ?? 0) <= windowStart) {
        this.attempts.delete(key);
      }
    }
    // Still full: forget the least recently active keys.
    for (const key of this.attempts.keys()) {
      if (this.attempts.size < this.maxKeys) {
        break;
      }
      this.attempts.delete(key);
    }
  }
}
