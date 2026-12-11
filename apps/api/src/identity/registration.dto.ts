import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Transform, Type } from "class-transformer";
import {
  IsEmail,
  IsIn,
  IsInt,
  IsJWT,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";

import { ROLES, type Role } from "../access/roles";
import { CLIENT_PLATFORMS, type ClientPlatform } from "./identity.dto";
import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH } from "./password";

export const GENDERS = ["male", "female"] as const;
export type GenderValue = (typeof GENDERS)[number];

export const REGISTRATION_STATUSES = ["pending", "accepted", "rejected"] as const;
export type RegistrationStatusValue = (typeof REGISTRATION_STATUSES)[number];

export const REGISTRATION_METHODS = ["google", "password"] as const;

/** + then 8 to 15 digits (E.164), so the number can be called or messaged from any country. */
export const PHONE_PATTERN = /^\+[1-9]\d{7,14}$/;
/** A calendar date, YYYY-MM-DD. The service checks that it is a real date in the past. */
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

/** The student's data (D-029), the same whichever way they register. */
export class StudentDetailsInput {
  @ApiProperty({ minLength: 2, maxLength: 200, description: "الاسم الكامل" })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(200)
  readonly fullName!: string;

  @ApiProperty({ example: "2005-03-14", description: "تاريخ الميلاد YYYY-MM-DD" })
  @IsString()
  @Matches(DATE_PATTERN)
  readonly birthDate!: string;

  @ApiProperty({ enum: GENDERS })
  @IsIn(GENDERS)
  readonly gender!: GenderValue;

  @ApiProperty({ minLength: 2, maxLength: 100, description: "الجنسية" })
  @Transform(trim)
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  readonly nationality!: string;

  @ApiProperty({
    example: "+966500000000",
    description: "رقم الهاتف بالصيغة الدولية، ويُفضَّل أن يكون عليه واتساب",
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === "string" ? value.replace(/[\s-]/g, "") : value,
  )
  @IsString()
  @Matches(PHONE_PATTERN)
  readonly phone!: string;
}

export class GoogleRegistrationInput extends StudentDetailsInput {
  @ApiProperty({ description: "رمز الهوية (ID token) الذي أصدرته Google للتطبيق" })
  @IsString()
  @MaxLength(8192)
  @IsJWT()
  readonly idToken!: string;
}

export class PasswordRegistrationInput extends StudentDetailsInput {
  @ApiProperty({ maxLength: 254 })
  @Transform(trim)
  @IsEmail()
  @MaxLength(254)
  readonly email!: string;

  @ApiProperty({ minLength: PASSWORD_MIN_LENGTH, maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @MinLength(PASSWORD_MIN_LENGTH)
  @MaxLength(PASSWORD_MAX_LENGTH)
  readonly password!: string;
}

export class RegistrationResult {
  @ApiProperty({ enum: ["pending"], description: "الحساب ينتظر قبول الإدارة (D-028)" })
  readonly status!: "pending";
}

export class PasswordSignInInput {
  @ApiProperty({ maxLength: 254 })
  @Transform(trim)
  @IsString()
  @MaxLength(254)
  readonly email!: string;

  @ApiProperty({ maxLength: PASSWORD_MAX_LENGTH })
  @IsString()
  @MinLength(1)
  @MaxLength(PASSWORD_MAX_LENGTH)
  readonly password!: string;

  @ApiProperty({ enum: ROLES, description: "واجهة الطالب وحدها تقبل الدخول بكلمة المرور (D-027)" })
  @IsIn(ROLES)
  readonly role!: Role;

  @ApiProperty({ enum: CLIENT_PLATFORMS })
  @IsIn(CLIENT_PLATFORMS)
  readonly platform!: ClientPlatform;
}

export const REGISTRATIONS_PAGE_SIZE_MAX = 100;
export const REGISTRATIONS_PAGE_SIZE_DEFAULT = 20;

export class ListRegistrationsQuery {
  @ApiPropertyOptional({ enum: REGISTRATION_STATUSES, default: "pending" })
  @IsOptional()
  @IsIn(REGISTRATION_STATUSES)
  readonly status?: RegistrationStatusValue;

  @ApiPropertyOptional({ minimum: 1, default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  readonly page?: number;

  @ApiPropertyOptional({
    minimum: 1,
    maximum: REGISTRATIONS_PAGE_SIZE_MAX,
    default: REGISTRATIONS_PAGE_SIZE_DEFAULT,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(REGISTRATIONS_PAGE_SIZE_MAX)
  readonly pageSize?: number;
}

export class RegistrationView {
  @ApiProperty({ format: "uuid" })
  readonly userId!: string;

  @ApiProperty()
  readonly email!: string;

  @ApiProperty({ enum: REGISTRATION_METHODS })
  readonly method!: (typeof REGISTRATION_METHODS)[number];

  @ApiProperty()
  readonly fullName!: string;

  @ApiProperty({ example: "2005-03-14" })
  readonly birthDate!: string;

  @ApiProperty({ enum: GENDERS })
  readonly gender!: GenderValue;

  @ApiProperty()
  readonly nationality!: string;

  @ApiProperty()
  readonly phone!: string;

  @ApiProperty({ enum: REGISTRATION_STATUSES })
  readonly status!: RegistrationStatusValue;

  @ApiProperty({ format: "date-time" })
  readonly createdAt!: string;

  @ApiProperty({ type: String, format: "date-time", nullable: true })
  readonly decidedAt!: string | null;
}

export class RegistrationPageView {
  @ApiProperty({ type: RegistrationView, isArray: true, description: "الأقدم أولاً" })
  readonly items!: RegistrationView[];

  @ApiProperty({ minimum: 1 })
  readonly page!: number;

  @ApiProperty({ minimum: 1 })
  readonly pageSize!: number;

  @ApiProperty({ minimum: 0 })
  readonly total!: number;
}

export class RegistrationParams {
  @ApiProperty({ format: "uuid" })
  @IsString()
  @Matches(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
  readonly userId!: string;
}
