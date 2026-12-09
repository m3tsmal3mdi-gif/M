import {
  type CanActivate,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
} from "@nestjs/common";
import type { Request, Response } from "express";

import { ApiException } from "../common/errors/api-error";
import { ErrorCode } from "../common/errors/error-codes";
import { type RateLimitPolicy, SlidingWindowRateLimiter } from "../common/http/rate-limiter";
import { requestIdOf } from "../common/http/request-id";

/**
 * Sign-in attempts allowed per visitor address: 20 in any 10 minutes. A person needs one or two
 * attempts, then keeps the session for 30 days (D-018); 20 still lets a class sharing one
 * internet address sign in together, while capping what one address can cost the server (each
 * attempt checks a token, queries the database and writes an audit entry).
 */
export const SIGN_IN_RATE_LIMIT_POLICY: RateLimitPolicy = { limit: 20, windowMs: 10 * 60 * 1000 };

/** Injection token for the policy. Tests replace it to exercise the limit quickly. */
export const SIGN_IN_RATE_LIMIT = Symbol("SIGN_IN_RATE_LIMIT");

/**
 * Limits sign-in attempts per visitor address (request.ip, see TRUST_PROXY_HOPS). Every attempt
 * counts, whatever its outcome, and a refused one answers 429 with Retry-After. Runs before the
 * body is validated, so malformed attempts count too.
 */
@Injectable()
export class SignInRateLimitGuard implements CanActivate {
  private readonly logger = new Logger("SignInRateLimit");
  private readonly limiter: SlidingWindowRateLimiter;

  constructor(@Inject(SIGN_IN_RATE_LIMIT) policy: RateLimitPolicy) {
    this.limiter = new SlidingWindowRateLimiter(policy);
  }

  canActivate(context: ExecutionContext): boolean {
    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const response = http.getResponse<Response>();

    const decision = this.limiter.attempt(request.ip ?? "unknown");
    if (decision.allowed) {
      return true;
    }

    const retryAfterSeconds = Math.ceil(decision.retryAfterMs / 1000);
    response.setHeader("Retry-After", String(retryAfterSeconds));
    // The address itself is personal data and is not logged.
    this.logger.warn({
      message: "Sign-in attempts limited",
      requestId: requestIdOf(response),
      retryAfterSeconds,
    });
    throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.TooManyRequests);
  }
}
