import { ApiProperty } from "@nestjs/swagger";
import { IsUUID } from "class-validator";

export class AssignTeacherInput {
  @ApiProperty({ format: "uuid", description: "معرّف طرح المادة في الفصل" })
  @IsUUID()
  readonly offeringId!: string;

  @ApiProperty({ format: "uuid", description: "معرّف المستخدم الذي يملك دور المعلم" })
  @IsUUID()
  readonly teacherId!: string;
}

export class AssignmentParams extends AssignTeacherInput {}

export class AssignmentView {
  @ApiProperty({ format: "uuid" })
  readonly offeringId!: string;

  @ApiProperty({ format: "uuid" })
  readonly teacherId!: string;
}

export class TeacherView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty()
  readonly email!: string;

  @ApiProperty({ type: String, nullable: true, description: "الاسم من حساب Google" })
  readonly name!: string | null;
}

export class AssignmentsView {
  @ApiProperty({ type: [AssignmentView] })
  readonly assignments!: AssignmentView[];

  @ApiProperty({ type: [TeacherView], description: "كل من يملك دور المعلم" })
  readonly teachers!: TeacherView[];

  @ApiProperty({
    type: [String],
    nullable: true,
    description: "المواد المطروحة التي يعمل عليها المشرف (نطاقه)، وnull للمالك",
  })
  readonly offeringIds!: string[] | null;
}

export class MyOfferingView {
  @ApiProperty({ format: "uuid" })
  readonly offeringId!: string;

  @ApiProperty()
  readonly subjectName!: string;

  @ApiProperty()
  readonly termName!: string;

  @ApiProperty()
  readonly yearName!: string;

  @ApiProperty()
  readonly stageName!: string;
}
