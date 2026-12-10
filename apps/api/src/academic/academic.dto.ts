import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsNotEmpty,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from "class-validator";

/**
 * Input and output shapes of the academic structure endpoints (D-016). Names and notes are
 * trimmed; a name cannot be empty, and an empty note is stored as no note.
 */

export const NAME_MAX_LENGTH = 200;
export const NOTE_MAX_LENGTH = 2000;
/** More siblings than any level of an institute's plan would hold; bounds the request size. */
export const ORDER_MAX_ITEMS = 500;

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === "string" ? value.trim() : value;
const trimNote = ({ value }: { value: unknown }): unknown => {
  if (typeof value !== "string") {
    return value;
  }
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
};

function NameField(required: boolean): PropertyDecorator {
  return (target, key) => {
    (required
      ? ApiProperty({ maxLength: NAME_MAX_LENGTH, description: "الاسم كما يُعرض" })
      : ApiPropertyOptional({ maxLength: NAME_MAX_LENGTH, description: "الاسم كما يُعرض" }))(
      target,
      key,
    );
    Transform(trim)(target, key);
    if (!required) {
      // Absent is allowed, null is not: IsOptional would let null through to a NOT NULL column.
      ValidateIf((_object, value) => value !== undefined)(target, key);
    }
    IsString()(target, key);
    IsNotEmpty()(target, key);
    MaxLength(NAME_MAX_LENGTH)(target, key);
  };
}

function NoteField(): PropertyDecorator {
  return (target, key) => {
    ApiPropertyOptional({
      type: String,
      nullable: true,
      maxLength: NOTE_MAX_LENGTH,
      description: "ملاحظة اختيارية. القيمة null أو النص الفارغ يحذفها",
    })(target, key);
    Transform(trimNote)(target, key);
    ValidateIf((_object, value) => value !== undefined && value !== null)(target, key);
    IsString()(target, key);
    MaxLength(NOTE_MAX_LENGTH)(target, key);
  };
}

function IdField(description: string, required = true): PropertyDecorator {
  return (target, key) => {
    (required
      ? ApiProperty({ format: "uuid", description })
      : ApiPropertyOptional({ format: "uuid", description }))(target, key);
    if (!required) {
      // Absent is allowed, null is not: IsOptional would let null through to a NOT NULL column.
      ValidateIf((_object, value) => value !== undefined)(target, key);
    }
    IsUUID()(target, key);
  };
}

const CLIENT_ID =
  "معرّف يختاره التطبيق اختيارياً. إن أُعيد الطلب بالمعرّف نفسه أُعيد العنصر الموجود دون إنشاء جديد";

// --- Parameters --------------------------------------------------------------------------------

export class LevelIdParams {
  @IdField("معرّف العنصر")
  readonly id!: string;
}

// --- Creation ----------------------------------------------------------------------------------

/** A stage or a department: top-level records. */
export class CreateTopLevelInput {
  @IdField(CLIENT_ID, false)
  readonly id?: string;

  @NameField(true)
  readonly name!: string;

  @NoteField()
  readonly note?: string | null;
}

export class CreateYearInput extends CreateTopLevelInput {
  @IdField("المرحلة التي تتبعها السنة")
  readonly stageId!: string;
}

export class CreateTermInput extends CreateTopLevelInput {
  @IdField("السنة التي يتبعها الفصل")
  readonly yearId!: string;
}

export class CreateSubjectInput extends CreateTopLevelInput {
  @IdField("القسم الذي تتبعه المادة")
  readonly departmentId!: string;
}

export class CreateBookInput extends CreateTopLevelInput {
  @IdField("المادة التي يُقرَّر لها الكتاب")
  readonly subjectId!: string;
}

export class CreateOfferingInput {
  @IdField(CLIENT_ID, false)
  readonly id?: string;

  @IdField("الفصل الذي تُطرح فيه المادة")
  readonly termId!: string;

  @IdField("المادة المطروحة. لا تُطرح المادة في الفصل الواحد أكثر من مرة")
  readonly subjectId!: string;

  @NoteField()
  readonly note?: string | null;
}

// --- Editing -----------------------------------------------------------------------------------

export class UpdateNamedInput {
  @NameField(false)
  readonly name?: string;

  @NoteField()
  readonly note?: string | null;
}

/** An offering has no name of its own: only its note is edited. */
export class UpdateOfferingInput {
  @NoteField()
  readonly note?: string | null;
}

// --- Reordering --------------------------------------------------------------------------------

export class ReorderTopLevelInput {
  @ApiProperty({
    type: [String],
    format: "uuid",
    maxItems: ORDER_MAX_ITEMS,
    description: "معرّفات كل العناصر بالترتيب الجديد، كل عنصر مرة واحدة",
  })
  @IsArray()
  @ArrayMaxSize(ORDER_MAX_ITEMS)
  @ArrayUnique()
  @IsUUID(undefined, { each: true })
  readonly ids!: string[];
}

export class ReorderYearsInput extends ReorderTopLevelInput {
  @IdField("المرحلة التي تُرتَّب سنواتها")
  readonly stageId!: string;
}

export class ReorderTermsInput extends ReorderTopLevelInput {
  @IdField("السنة التي تُرتَّب فصولها")
  readonly yearId!: string;
}

export class ReorderSubjectsInput extends ReorderTopLevelInput {
  @IdField("القسم الذي تُرتَّب مواده")
  readonly departmentId!: string;
}

export class ReorderOfferingsInput extends ReorderTopLevelInput {
  @IdField("الفصل الذي تُرتَّب مواده المطروحة")
  readonly termId!: string;
}

export class ReorderBooksInput extends ReorderTopLevelInput {
  @IdField("المادة التي تُرتَّب كتبها")
  readonly subjectId!: string;
}

// --- Views -------------------------------------------------------------------------------------

export class LevelView {
  @ApiProperty({ format: "uuid" })
  readonly id!: string;

  @ApiProperty({ description: "الترتيب بين العناصر الشقيقة، من الصفر" })
  readonly position!: number;

  @ApiProperty({ type: String, nullable: true })
  readonly note!: string | null;
}

export class StageView extends LevelView {
  @ApiProperty()
  readonly name!: string;
}

export class DepartmentView extends StageView {}

export class YearView extends StageView {
  @ApiProperty({ format: "uuid" })
  readonly stageId!: string;
}

export class TermView extends StageView {
  @ApiProperty({ format: "uuid" })
  readonly yearId!: string;
}

export class SubjectView extends StageView {
  @ApiProperty({ format: "uuid" })
  readonly departmentId!: string;
}

export class BookView extends StageView {
  @ApiProperty({ format: "uuid" })
  readonly subjectId!: string;
}

export class OfferingView extends LevelView {
  @ApiProperty({ format: "uuid" })
  readonly termId!: string;

  @ApiProperty({ format: "uuid", description: "المادة المطروحة؛ اسمها وقسمها في departments" })
  readonly subjectId!: string;
}

// --- The whole plan ----------------------------------------------------------------------------

export class PlanTerm extends TermView {
  @ApiProperty({ type: [OfferingView], description: "المواد المطروحة في الفصل، مرتبة" })
  readonly offerings!: OfferingView[];
}

export class PlanYear extends YearView {
  @ApiProperty({ type: [PlanTerm] })
  readonly terms!: PlanTerm[];
}

export class PlanStage extends StageView {
  @ApiProperty({ type: [PlanYear] })
  readonly years!: PlanYear[];
}

export class PlanSubject extends SubjectView {
  @ApiProperty({ type: [BookView] })
  readonly books!: BookView[];
}

export class PlanDepartment extends DepartmentView {
  @ApiProperty({ type: [PlanSubject] })
  readonly subjects!: PlanSubject[];
}

export class PlanView {
  @ApiProperty({ type: [PlanStage], description: "المراحل ثم سنواتها ثم فصولها، كلها مرتبة" })
  readonly stages!: PlanStage[];

  @ApiProperty({ type: [PlanDepartment], description: "الأقسام ثم موادها ثم كتبها، كلها مرتبة" })
  readonly departments!: PlanDepartment[];
}
