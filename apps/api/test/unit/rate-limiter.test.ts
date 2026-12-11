import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { SlidingWindowRateLimiter } from "../../src/common/http/rate-limiter";
import { countForwardedFor } from "../../src/common/http/request-logger";
import { SIGN_IN_RATE_LIMIT_POLICY } from "../../src/identity/sign-in-rate-limit.guard";

const MINUTE = 60_000;

describe("SlidingWindowRateLimiter", () => {
  it("allows `limit` attempts in a window, then refuses with the time left", () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 3, windowMs: 10 * MINUTE });
    assert.deepEqual(limiter.attempt("a", 0), { allowed: true });
    assert.deepEqual(limiter.attempt("a", 1 * MINUTE), { allowed: true });
    assert.deepEqual(limiter.attempt("a", 2 * MINUTE), { allowed: true });
    // The first attempt leaves the window at minute 10.
    assert.deepEqual(limiter.attempt("a", 4 * MINUTE), {
      allowed: false,
      retryAfterMs: 6 * MINUTE,
    });
  });

  it("lets the key in again as soon as its oldest attempt leaves the window", () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 2, windowMs: 10 * MINUTE });
    limiter.attempt("a", 0);
    limiter.attempt("a", 5 * MINUTE);
    assert.equal(limiter.attempt("a", 10 * MINUTE - 1).allowed, false);
    assert.equal(limiter.attempt("a", 10 * MINUTE).allowed, true);
    // The window slides: attempts at 5 and 10 are both still in it.
    assert.equal(limiter.attempt("a", 11 * MINUTE).allowed, false);
  });

  it("does not count refused attempts, so waiting always works", () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: MINUTE });
    limiter.attempt("a", 0);
    for (let time = 1; time < MINUTE; time += 1000) {
      assert.equal(limiter.attempt("a", time).allowed, false);
    }
    assert.equal(limiter.attempt("a", MINUTE).allowed, true);
  });

  it("counts each key separately", () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: MINUTE });
    assert.equal(limiter.attempt("203.0.113.1", 0).allowed, true);
    assert.equal(limiter.attempt("203.0.113.2", 0).allowed, true);
    assert.equal(limiter.attempt("203.0.113.1", 1).allowed, false);
  });

  it("keeps memory bounded, forgetting expired keys first, then the least recent", () => {
    const limiter = new SlidingWindowRateLimiter({ limit: 1, windowMs: MINUTE }, 3);
    limiter.attempt("old", 0);
    limiter.attempt("b", 2 * MINUTE);
    limiter.attempt("c", 2 * MINUTE);
    limiter.attempt("d", 2 * MINUTE);
    assert.equal(limiter.size, 3);
    // "old" expired and was dropped; "b", "c" and "d" are still limited.
    assert.equal(limiter.attempt("c", 2 * MINUTE + 1).allowed, false);
    limiter.attempt("e", 2 * MINUTE + 2);
    assert.equal(limiter.size, 3);
    // Nothing had expired, so the least recently active key ("b") was dropped.
    assert.equal(limiter.attempt("b", 2 * MINUTE + 3).allowed, true);
  });

  it("uses the proposed sign-in policy: 20 attempts in any 10 minutes", () => {
    assert.deepEqual(SIGN_IN_RATE_LIMIT_POLICY, { limit: 20, windowMs: 10 * MINUTE });
  });
});

describe("countForwardedFor", () => {
  it("counts the addresses in X-Forwarded-For without keeping them", () => {
    assert.equal(countForwardedFor(undefined), 0);
    assert.equal(countForwardedFor(""), 0);
    assert.equal(countForwardedFor("203.0.113.1"), 1);
    assert.equal(countForwardedFor("203.0.113.1, 2a06:98c0:3600::103,10.0.0.1"), 3);
    assert.equal(countForwardedFor(["203.0.113.1", "10.0.0.1, 10.0.0.2"]), 3);
  });
});
