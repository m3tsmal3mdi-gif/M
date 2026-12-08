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
  ],
  exports: [AuthenticationGuard, SessionService],
})
export class IdentityModule {}
