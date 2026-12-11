import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";

import { AuthenticationGuard } from "../identity/authentication.guard";
import { IdentityModule } from "../identity/identity.module";
import { AccessController } from "./access.controller";
import { AccessService } from "./access.service";
import { InitialOwnerService } from "./initial-owner.service";
import { RolesGuard } from "./roles.guard";

/**
 * Authorisation: what a signed-in caller may do. Registers the two global guards, in this
 * order: authentication (a valid session), then roles (the session's role is allowed here).
 * Grants the first owner at startup when none exists (D-020).
 */
@Module({
  imports: [IdentityModule],
  controllers: [AccessController],
  providers: [
    AccessService,
    InitialOwnerService,
    { provide: APP_GUARD, useExisting: AuthenticationGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AccessModule {}
