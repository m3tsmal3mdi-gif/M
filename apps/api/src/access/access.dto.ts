import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";

import { ROLES, type Role } from "./roles";

export class UserRoleParams {
  @ApiProperty({ format: "uuid" })
  @IsUUID("4")
  readonly userId!: string;

  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES)
  readonly role!: Role;
}

export class GrantRoleInput {
  @ApiProperty({
    example: "name@example.org",
    description:
      "بريد حساب Google للشخص. إن لم يكن مسجلاً يُسجَّل به، ويُربط حسابه عند أول دخول له بعد أن تتحقق Google من البريد",
  })
  @IsEmail()
  @MaxLength(254)
  readonly email!: string;

  @ApiProperty({ enum: ROLES })
  @IsIn(ROLES)
  readonly role!: Role;
}

export class UserRolesView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty({ enum: ROLES, isArray: true, description: "أدوار المستخدم بعد العملية" })
  readonly roles!: Role[];
}

/** Largest page of the users list; the client asks for less. */
export const USERS_PAGE_SIZE_MAX = 100;
export const USERS_PAGE_SIZE_DEFAULT = 20;

export class ListUsersQuery {
  @ApiPropertyOptional({
    description: "جزء من البريد أو الاسم، بلا تمييز بين الحروف الكبيرة والصغيرة. فارغاً يعرض الجميع",
    maxLength: 254,
  })
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value))
  @IsString()
  @MaxLength(254)
  readonly q?: string;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly page?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: USERS_PAGE_SIZE_MAX,
    default: USERS_PAGE_SIZE_DEFAULT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(USERS_PAGE_SIZE_MAX)
  readonly pageSize?: number;
}

export class UserSummaryView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty({ example: "name@example.org" })
  readonly email!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description: "الاسم من حساب Google، أو null قبل أول دخول",
  })
  readonly name!: string | null;

  @ApiProperty({ enum: ROLES, isArray: true, description: "بترتيب الدستور" })
  readonly roles!: Role[];

  @ApiProperty({
    type: String,
    format: "date-time",
    nullable: true,
    description: "آخر دخول ناجح من سجل العمليات، أو null لمن لم يدخل قط",
  })
  readonly lastSignInAt!: string | null;
}

export class UserPageView {
  @ApiProperty({ type: UserSummaryView, isArray: true, description: "مرتبون بالبريد" })
  readonly items!: UserSummaryView[];

  @ApiProperty({ minimum: 1 })
  readonly page!: number;

  @ApiProperty({ minimum: 1 })
  readonly pageSize!: number;

  @ApiProperty({ minimum: 0, description: "عدد المستخدمين المطابقين للبحث كله" })
  readonly total!: number;
}
