import { Module } from "@nestjs/common";

import { SupervisionModule } from "../supervision/supervision.module";
import { TeachingController } from "./teaching.controller";
import { TeachingService } from "./teaching.service";

/** Teachers assigned to the subjects offered in each term (D-030). */
@Module({
  imports: [SupervisionModule],
  controllers: [TeachingController],
  providers: [TeachingService],
})
export class TeachingModule {}
