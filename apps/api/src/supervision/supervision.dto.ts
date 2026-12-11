import { ApiProperty } from "@nestjs/swagger";
import { IsIn, IsUUID } from "class-validator";

export const SCOPE_KINDS = ["stage", "year", "department"] as const;
export type ScopeKindValue = (typeof SCOPE_KINDS)[number];

export class AddScopeInput {
  @ApiProperty({ format: "uuid", description: "معرّف المستخدم الذي يملك دور المشرف" })
  @IsUUID()
  readonly supervisorId!: string;

  @ApiProperty({ enum: SCOPE_KINDS, description: "مرحلة أو سنة (دفعة) أو قسم" })
  @IsIn(SCOPE_KINDS)
  readonly kind!: ScopeKindValue;

  @ApiProperty({ format: "uuid", description: "معرّف المرحلة أو السنة أو القسم" })
  @IsUUID()
  readonly targetId!: string;
}

export class ScopeParams {
  @ApiProperty({ format: "uuid" })
  @IsUUID()
  readonly id!: string;
}

export class ScopeView {
  @ApiProperty({ format: "uuid" })
  readonly id!: string;

  @ApiProperty({ format: "uuid" })
  readonly supervisorId!: string;

  @ApiProperty({ enum: SCOPE_KINDS })
  readonly kind!: ScopeKindValue;

  @ApiProperty({ format: "uuid" })
  readonly targetId!: string;
}

export class SupervisorView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty()
  readonly email!: string;

  @ApiProperty({ type: String, nullable: true })
  readonly name!: string | null;
}

export class ScopesView {
  @ApiProperty({ type: [ScopeView] })
  readonly scopes!: ScopeView[];

  @ApiProperty({ type: [SupervisorView], description: "كل من يملك دور المشرف" })
  readonly supervisors!: SupervisorView[];
}
