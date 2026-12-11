import { Module } from "@nestjs/common";

import { SupervisionController } from "./supervision.controller";
import { SupervisionService } from "./supervision.service";

/** The supervisors' scopes (D-031). Other modules limit a supervisor's work with it. */
@Module({
  controllers: [SupervisionController],
  providers: [SupervisionService],
  exports: [SupervisionService],
})
export class SupervisionModule {}
