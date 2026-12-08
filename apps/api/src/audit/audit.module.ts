import { Global, Module } from "@nestjs/common";

import { AuditService } from "./audit.service";

/** The central audit log (article 54), available to every module. */
@Global()
@Module({
  providers: [AuditService],
  exports: [AuditService],
})
export class AuditModule {}
