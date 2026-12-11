import { Module } from "@nestjs/common";

import { AuthenticationGuard } from "./authentication.guard";
import {
  createGoogleSigningKeys,
  GOOGLE_SIGNING_KEYS,
  GoogleIdTokenVerifier,
} from "./google-id-token.verifier";
import { IdentityController } from "./identity.controller";
import { IdentityService } from "./identity.service";
import { SessionService } from "./session.service";
import {
  SIGN_IN_RATE_LIMIT,
  SIGN_IN_RATE_LIMIT_POLICY,
  SignInRateLimitGuard,
} from "./sign-in-rate-limit.guard";

/**
 * Authentication: who the caller is. Sign-in with Google, sessions and sign-out. What a caller
 * may do is decided by the access module (article 43).
 */
@Module({
  controllers: [IdentityController],
  providers: [
    { provide: GOOGLE_SIGNING_KEYS, useFactory: createGoogleSigningKeys },
    GoogleIdTokenVerifier,
    SessionService,
    IdentityService,
    AuthenticationGuard,
    { provide: SIGN_IN_RATE_LIMIT, useValue: SIGN_IN_RATE_LIMIT_POLICY },
    SignInRateLimitGuard,
  ],
  exports: [AuthenticationGuard, SessionService],
})
export class IdentityModule {}
