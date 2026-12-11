import { Module } from "@nestjs/common";

import { TeachingController } from "./teaching.controller";
import { TeachingService } from "./teaching.service";

/** Teachers assigned to the subjects offered in each term (D-030). */
@Module({ controllers: [TeachingController], providers: [TeachingService] })
export class TeachingModule {}
