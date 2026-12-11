import { Module } from "@nestjs/common";

import {
  AcademicBooksController,
  AcademicDepartmentsController,
  AcademicOfferingsController,
  AcademicPlanController,
  AcademicStagesController,
  AcademicSubjectsController,
  AcademicTermsController,
  AcademicYearsController,
} from "./academic.controller";
import { AcademicService } from "./academic.service";

/** The academic structure: stages, years, terms, departments, subjects, offerings and books. */
@Module({
  controllers: [
    AcademicPlanController,
    AcademicStagesController,
    AcademicYearsController,
    AcademicTermsController,
    AcademicDepartmentsController,
    AcademicSubjectsController,
    AcademicOfferingsController,
    AcademicBooksController,
  ],
  providers: [AcademicService],
})
export class AcademicModule {}
